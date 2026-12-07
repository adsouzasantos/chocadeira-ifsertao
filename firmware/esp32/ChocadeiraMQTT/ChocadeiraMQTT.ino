/*
 * Chocadeira Inteligente IFSertãoPB: firmware de instrumentação (ESP32 real)
 *
 * Baseado no firmware de teste com Blynk, mantendo o mesmo hardware e a mesma
 * calibração. As leituras agora vão por MQTT para a plataforma web.
 *
 *   DHT21 (AM2301)        GPIO 15  temperatura e umidade
 *   Sensor de nível       GPIO 34  analógico, calibração em 3 pontos
 *   Buzzer ativo          GPIO 23  HIGH = ligado
 *
 * Funções locais, que não dependem da internet:
 *   - buzzer quando a água fica baixa (liga em 20%, desliga em 23%) ou quando
 *     a temperatura fica fora da faixa local por mais de 2 minutos;
 *   - leituras guardadas na memória durante quedas de internet e reenviadas
 *     depois (entram no histórico do site sem gerar alarmes).
 *
 * Bibliotecas (Gerenciador de Bibliotecas da Arduino IDE):
 *   - "DHT sensor library" (Adafruit) e "Adafruit Unified Sensor"
 *   - "MQTT" (Joël Gähwiler)
 */
#include <DHT.h>
#include <MQTT.h>
#include <WiFi.h>
#include <WiFiClientSecure.h>
#include <time.h>

#include "segredos.h"  // Wi-Fi, broker, código do dispositivo e senha (não vai para o GitHub)

const char* FW_VERSION = "1.2.0";

// ---------- Pinos ----------
#define DHT_PIN 15
#define DHTTYPE DHT21
#define WATER_PIN 34
#define BUZZER_PIN 23

// ---------- Tempos ----------
const uint32_t LEITURA_MS = 2000;      // leitura local dos sensores (mínimo para o DHT21)
const uint32_t PUBLICACAO_MS = 30000;  // envio periódico, mesmo sem variação
const uint32_t ENVIO_MIN_MS = 10000;   // envio antecipado quando a leitura muda (no máximo 1 a cada 10 s)
const float VARIACAO_TEMP_C = 0.2;     // mudanças que antecipam o envio
const float VARIACAO_UMID_PCT = 1.0;
const float VARIACAO_AGUA_PCT = 3.0;
const uint32_t DHT_VALIDADE_MS = 10000;  // leitura do DHT mais antiga que isso é tratada como falha

// ---------- Ajuste fino (calibração) ----------
// Compare com um termômetro de referência no mesmo ponto e informe a diferença.
// Ex.: referência 39,8 °C e ESP32 38,8 °C -> TEMP_OFFSET_C = 1.0
const float TEMP_OFFSET_C = 0.0;
const float UMID_OFFSET_PCT = 0.0;

// ---------- Calibração do sensor de nível (medida no seu sensor) ----------
const int ADC_EMPTY = 0;
const int ADC_HALF = 3400;
const int ADC_FULL = 4095;

// ---------- Alarmes locais (buzzer) ----------
const float ALARM_ON_LEVEL = 20.0;   // liga com 20% ou menos
const float ALARM_OFF_LEVEL = 23.0;  // desliga só com 23% ou mais
const bool BUZZER_TEMPERATURA = true;
const float TEMP_MIN_LOCAL = 36.5;   // faixa local mais larga que a do site:
const float TEMP_MAX_LOCAL = 38.5;   // o buzzer só avisa situações graves
const uint32_t TEMP_ATRASO_MS = 120000;  // fora da faixa por 2 min (evita alarme ao abrir a porta)

DHT dht(DHT_PIN, DHTTYPE);
WiFiClientSecure net;
MQTTClient mqtt(768);

char topicTelemetry[96];
char topicStatus[96];

// Estado atual dos sensores
float temperatura = NAN;
float umidade = NAN;
uint32_t ultimaLeituraDhtOk = 0;
float nivelAgua = 0.0;
int leituraAgua = 0;
bool alarmeAgua = false;
bool alarmeTemperatura = false;
uint32_t tempForaDesde = 0;

// Leituras guardadas durante quedas de internet (~1 hora com envio a cada 30 s)
struct Leitura {
  time_t ts;
  uint32_t seq;
  float temperatura;
  float umidade;
  int agua;
};
const int BUFFER_MAX = 120;
Leitura buffer[BUFFER_MAX];
int bufInicio = 0, bufQtd = 0;

uint32_t seq = 0;
uint32_t ultimaLeituraLocal = 0;
uint32_t ultimaPublicacao = 0;
float tempEnviada = NAN, umidEnviada = NAN, aguaEnviada = NAN;  // valores do último envio
uint32_t ultimaTentativaWifi = 0;
uint32_t ultimaTentativaMqtt = 0;

// ============================== Sensores ==============================

// Média de 20 leituras para reduzir oscilações
int lerSensorAgua() {
  long soma = 0;
  for (int i = 0; i < 20; i++) {
    soma += analogRead(WATER_PIN);
    delay(5);
  }
  return soma / 20;
}

// Conversão usando os três pontos medidos
float calcularNivel(int adc) {
  if (adc <= ADC_EMPTY) return 0.0;
  if (adc < ADC_HALF) return 50.0 * (adc - ADC_EMPTY) / (ADC_HALF - ADC_EMPTY);
  if (adc < ADC_FULL) return 50.0 + 50.0 * (adc - ADC_HALF) / (ADC_FULL - ADC_HALF);
  return 100.0;
}

void atualizarSensores() {
  float t = dht.readTemperature();
  float h = dht.readHumidity();
  if (!isnan(t) && !isnan(h)) {
    temperatura = t + TEMP_OFFSET_C;
    umidade = constrain(h + UMID_OFFSET_PCT, 0.0, 100.0);
    ultimaLeituraDhtOk = millis();
  }

  leituraAgua = lerSensorAgua();
  nivelAgua = calcularNivel(leituraAgua);

  // Histerese da água: liga em 20% ou menos; desliga somente ao atingir 23% ou mais
  if (!alarmeAgua && nivelAgua <= ALARM_ON_LEVEL) alarmeAgua = true;
  else if (alarmeAgua && nivelAgua >= ALARM_OFF_LEVEL) alarmeAgua = false;

  // Temperatura fora da faixa local por mais de 2 minutos
  bool dhtOk = millis() - ultimaLeituraDhtOk < DHT_VALIDADE_MS;
  bool fora = dhtOk && (temperatura < TEMP_MIN_LOCAL || temperatura > TEMP_MAX_LOCAL);
  if (fora) {
    if (tempForaDesde == 0) tempForaDesde = millis();
    alarmeTemperatura = BUZZER_TEMPERATURA && millis() - tempForaDesde >= TEMP_ATRASO_MS;
  } else {
    tempForaDesde = 0;
    alarmeTemperatura = false;
  }
}

// Buzzer intermitente (1 s ligado, 1 s desligado) enquanto houver alarme local
void atualizarBuzzer() {
  bool ligar = (alarmeAgua || alarmeTemperatura) && (millis() / 1000) % 2 == 0;
  digitalWrite(BUZZER_PIN, ligar ? HIGH : LOW);
}

void mostrarNoSerial() {
  Serial.println("\n===== CHOCADEIRA =====");
  Serial.print("Temperatura: ");
  if (millis() - ultimaLeituraDhtOk < DHT_VALIDADE_MS) Serial.printf("%.1f C\n", temperatura);
  else Serial.println("Erro de leitura");
  Serial.print("Umidade: ");
  if (millis() - ultimaLeituraDhtOk < DHT_VALIDADE_MS) Serial.printf("%.1f %%\n", umidade);
  else Serial.println("Erro de leitura");
  Serial.printf("Leitura ADC: %d\n", leituraAgua);
  Serial.printf("Nivel estimado: %.1f %%\n", nivelAgua);
  Serial.printf("Alarme de agua: %s\n", alarmeAgua ? "ATIVO" : "DESLIGADO");
  Serial.printf("Alarme de temperatura: %s\n", alarmeTemperatura ? "ATIVO" : "DESLIGADO");
  Serial.printf("Wi-Fi: %s | Broker: %s | Guardadas: %d\n", WiFi.status() == WL_CONNECTED ? "ok" : "sem conexao",
                mqtt.connected() ? "ok" : "sem conexao", bufQtd);
}

// ============================== Conexões ==============================

bool relogioSincronizado() { return time(nullptr) > 1700000000; }

// Não bloqueia: o buzzer e as leituras continuam funcionando sem internet
void manterWifi() {
  if (WiFi.status() == WL_CONNECTED) return;
  if (ultimaTentativaWifi != 0 && millis() - ultimaTentativaWifi < 15000) return;
  ultimaTentativaWifi = millis();
  Serial.printf("Conectando ao Wi-Fi \"%s\"...\n", WIFI_SSID);
  WiFi.disconnect();
  WiFi.begin(WIFI_SSID, WIFI_PASS);
}

void manterMqtt() {
  if (mqtt.connected() || WiFi.status() != WL_CONNECTED) return;
  if (ultimaTentativaMqtt != 0 && millis() - ultimaTentativaMqtt < 10000) return;
  ultimaTentativaMqtt = millis();

  Serial.printf("Conectando ao broker %s... ", MQTT_HOST);
  // Last Will: se a energia ou a internet cair sem aviso, o broker publica "offline"
  mqtt.setWill(topicStatus, "offline", true, 1);
  if (mqtt.connect(DEVICE_KEY, DEVICE_KEY, MQTT_PASS)) {
    Serial.println("conectado.");
    mqtt.publish(topicStatus, "online", true, 1);
  } else {
    // returnCode 4 ou 5 = usuário ou senha recusados pelo broker
    Serial.printf("falhou (erro %d, retorno %d).\n", mqtt.lastError(), mqtt.returnCode());
  }
}

// ============================== Envio ==============================

void numeroOuNull(char* dst, size_t n, float v, int casas) {
  if (isnan(v)) snprintf(dst, n, "null");
  else snprintf(dst, n, "%.*f", casas, v);
}

/** Mensagem no formato do contrato v1 da plataforma. */
void montarJson(const Leitura& l, bool replay, char* out, size_t n) {
  char t[16], h[16], ts[32];
  numeroOuNull(t, sizeof(t), l.temperatura, 2);
  numeroOuNull(h, sizeof(h), l.umidade, 1);
  struct tm utc;
  gmtime_r(&l.ts, &utc);
  strftime(ts, sizeof(ts), "%Y-%m-%dT%H:%M:%SZ", &utc);
  int rssi = WiFi.RSSI();
  if (rssi > 0 || rssi < -127) rssi = -127;
  snprintf(out, n,
           "{\"v\":1,\"seq\":%lu,\"ts\":\"%s\","
           "\"sensors\":{\"temperature_c\":%s,\"humidity_pct\":%s,\"water_level_pct\":%d},"
           "\"diag\":{\"rssi\":%d,\"uptime_s\":%lu,\"fw\":\"%s\",\"replay\":%s}}",
           (unsigned long)l.seq, ts, t, h, l.agua, rssi, (unsigned long)(millis() / 1000), FW_VERSION,
           replay ? "true" : "false");
}

bool publicar(const Leitura& l, bool replay) {
  if (!mqtt.connected()) return false;
  char json[400];
  montarJson(l, replay, json, sizeof(json));
  bool ok = mqtt.publish(topicTelemetry, json, false, 1);  // QoS 1
  Serial.printf("%s %s\n", ok ? (replay ? "Reenviada:" : "Publicada:") : "Falha ao publicar:", json);
  return ok;
}

void guardar(const Leitura& l) {
  int pos = (bufInicio + bufQtd) % BUFFER_MAX;
  buffer[pos] = l;
  if (bufQtd < BUFFER_MAX) bufQtd++;
  else bufInicio = (bufInicio + 1) % BUFFER_MAX;  // memória cheia: descarta a mais antiga
}

// Leitura mudou o suficiente desde o último envio? (envio antecipado, para o site acompanhar rápido)
bool mudouBastante() {
  if (!mqtt.connected() || millis() - ultimaPublicacao < ENVIO_MIN_MS) return false;  // sem conexão, mantém o ritmo de 30 s
  bool dhtOk = millis() - ultimaLeituraDhtOk < DHT_VALIDADE_MS;
  if (dhtOk && (isnan(tempEnviada) || fabs(temperatura - tempEnviada) >= VARIACAO_TEMP_C)) return true;
  if (dhtOk && (isnan(umidEnviada) || fabs(umidade - umidEnviada) >= VARIACAO_UMID_PCT)) return true;
  if (isnan(aguaEnviada) || fabs(nivelAgua - aguaEnviada) >= VARIACAO_AGUA_PCT) return true;
  return false;
}

Leitura leituraAtual() {
  Leitura l;
  l.ts = time(nullptr);
  l.seq = seq++;
  // Falha persistente do DHT21 vai como null: o site abre o alarme "falha de sensor"
  bool dhtOk = millis() - ultimaLeituraDhtOk < DHT_VALIDADE_MS;
  l.temperatura = dhtOk ? temperatura : NAN;
  l.umidade = dhtOk ? umidade : NAN;
  l.agua = (int)lround(nivelAgua);
  tempEnviada = l.temperatura;
  umidEnviada = l.umidade;
  aguaEnviada = nivelAgua;
  return l;
}

// ============================== Programa ==============================

void setup() {
  Serial.begin(115200);
  pinMode(BUZZER_PIN, OUTPUT);
  digitalWrite(BUZZER_PIN, LOW);
  analogReadResolution(12);
  dht.begin();

  Serial.printf("\nIniciando chocadeira (firmware %s, dispositivo %s)...\n", FW_VERSION, DEVICE_KEY);

  snprintf(topicTelemetry, sizeof(topicTelemetry), "chocadeira/v1/%s/telemetry", DEVICE_KEY);
  snprintf(topicStatus, sizeof(topicStatus), "chocadeira/v1/%s/status", DEVICE_KEY);

  WiFi.mode(WIFI_STA);
  WiFi.setAutoReconnect(true);
  manterWifi();
  configTime(0, 0, "pool.ntp.org", "time.google.com");  // horário em UTC

  if (strlen(CA_CERT) > 100) {
    net.setCACert(CA_CERT);
    Serial.println("Certificado do broker configurado.");
  } else {
    net.setInsecure();
    Serial.println("AVISO: certificado do broker nao configurado (aceitavel so para testes).");
  }
  mqtt.begin(MQTT_HOST, MQTT_PORT, net);
  mqtt.setKeepAlive(30);
  mqtt.setCleanSession(true);
  mqtt.setTimeout(5000);
}

void loop() {
  manterWifi();
  manterMqtt();
  mqtt.loop();

  if (millis() - ultimaLeituraLocal >= LEITURA_MS || ultimaLeituraLocal == 0) {
    ultimaLeituraLocal = millis();
    atualizarSensores();
  }
  atualizarBuzzer();

  if (millis() - ultimaPublicacao >= PUBLICACAO_MS || ultimaPublicacao == 0 || mudouBastante()) {
    ultimaPublicacao = millis();
    mostrarNoSerial();
    if (!relogioSincronizado()) {
      // Sem horário confiável a leitura não pode entrar no histórico
      Serial.println("Aguardando sincronizacao do relogio (NTP)...");
    } else {
      Leitura l = leituraAtual();
      if (!publicar(l, false)) {
        guardar(l);
        Serial.printf("Sem conexao: leitura guardada (%d na memoria).\n", bufQtd);
      }
    }
  }

  // Com a conexão de volta, reenvia uma leitura guardada por vez
  if (bufQtd > 0 && mqtt.connected()) {
    if (publicar(buffer[bufInicio], true)) {
      bufInicio = (bufInicio + 1) % BUFFER_MAX;
      bufQtd--;
    }
  }

  delay(10);
}

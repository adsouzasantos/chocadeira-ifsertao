/*
 * Chocadeira Inteligente IFSertãoPB: firmware de instrumentação (versão para o Wokwi)
 *
 * Lê temperatura e umidade (DHT22), nível de água (potenciômetro simulando o
 * sensor de nível) e a presença da rede elétrica (chave deslizante), e publica
 * no broker MQTT seguindo o contrato v1 da plataforma.
 *
 * Funções locais, independentes da internet:
 *   - buzzer quando a temperatura ou a água saem da faixa;
 *   - leituras guardadas na memória durante quedas de rede e reenviadas depois
 *     (marcadas como "replay", entram no histórico sem gerar alarmes).
 *
 * Bibliotecas: MQTT (Joël Gähwiler) e DHT sensor library for ESPx (DHTesp).
 */
#include <DHTesp.h>
#include <MQTT.h>
#include <WiFi.h>
#include <WiFiClientSecure.h>
#include <time.h>

// ============================== CONFIGURAÇÃO ==============================
// Rede Wi-Fi (no Wokwi use "Wokwi-GUEST", sem senha)
const char* WIFI_SSID = "Wokwi-GUEST";
const char* WIFI_PASS = "";

// Broker MQTT (EMQX Serverless: "Address" do deployment, porta TLS 8883)
const char* MQTT_HOST = "SEU-ENDERECO.emqxsl.com";
const int MQTT_PORT = 8883;

// Identificador gerado pela plataforma (página "Dispositivo" da chocadeira)
const char* DEVICE_KEY = "chc-b8715a7e52fd";
// Credencial criada no broker para ESTE dispositivo (senha só com letras e números)
const char* MQTT_USER = "chc-b8715a7e52fd";
const char* MQTT_PASS = "SENHA-DO-DISPOSITIVO";

const char* FW_VERSION = "wokwi-1.0.0";

// Intervalo entre leituras. Na chocadeira real use 30 s; no teste, 10 s mostra resultados mais rápido.
const uint32_t INTERVALO_MS = 10000;

// Limites do alarme local (buzzer). Os alarmes da plataforma usam os limites configurados no site.
const float TEMP_MIN_LOCAL = 37.0;
const float TEMP_MAX_LOCAL = 38.0;
const int AGUA_MIN_LOCAL = 20;

// Pinos
const int PIN_DHT = 15;
const int PIN_NIVEL = 34;    // entrada analógica do sensor de nível (potenciômetro no Wokwi)
const int PIN_BUZZER = 13;
const int PIN_LED = 2;       // aceso = conectado ao broker
const int PIN_ENERGIA = 27;  // chave: ligada ao GND = sem rede elétrica (na bateria)
// ==========================================================================

DHTesp dht;
WiFiClientSecure net;
MQTTClient mqtt(768);

char topicTelemetry[96];
char topicStatus[96];

struct Leitura {
  time_t ts;
  uint32_t seq;
  float temperatura;  // NAN = falha do sensor
  float umidade;      // NAN = falha do sensor
  int agua;
  bool energia;
};

// Memória para quedas de rede: ~20 minutos com leituras a cada 10 s
const int BUFFER_MAX = 120;
Leitura buffer[BUFFER_MAX];
int bufInicio = 0, bufQtd = 0;

uint32_t seq = 0;
uint32_t ultimaLeitura = 0;
uint32_t ultimaTentativaMqtt = 0;
bool alarmeLocal = false;

bool relogioSincronizado() { return time(nullptr) > 1700000000; }

void guardar(const Leitura& l) {
  int pos = (bufInicio + bufQtd) % BUFFER_MAX;
  buffer[pos] = l;
  if (bufQtd < BUFFER_MAX) bufQtd++;
  else bufInicio = (bufInicio + 1) % BUFFER_MAX;  // cheio: descarta a mais antiga
}

void numeroOuNull(char* dst, size_t n, float v, int casas) {
  if (isnan(v)) snprintf(dst, n, "null");
  else snprintf(dst, n, "%.*f", casas, v);
}

/** Monta a mensagem no formato do contrato v1. */
void montarJson(const Leitura& l, bool replay, char* out, size_t n) {
  char t[16], h[16], ts[32];
  numeroOuNull(t, sizeof(t), l.temperatura, 2);
  numeroOuNull(h, sizeof(h), l.umidade, 1);
  struct tm utc;
  gmtime_r(&l.ts, &utc);
  strftime(ts, sizeof(ts), "%Y-%m-%dT%H:%M:%SZ", &utc);
  int rssi = WiFi.RSSI();
  if (rssi > 0) rssi = 0;
  snprintf(out, n,
           "{\"v\":1,\"seq\":%lu,\"ts\":\"%s\","
           "\"sensors\":{\"temperature_c\":%s,\"humidity_pct\":%s,\"water_level_pct\":%d},"
           "\"diag\":{\"rssi\":%d,\"uptime_s\":%lu,\"fw\":\"%s\",\"mains_power\":%s,\"replay\":%s}}",
           (unsigned long)l.seq, ts, t, h, l.agua, rssi, (unsigned long)(millis() / 1000), FW_VERSION,
           l.energia ? "true" : "false", replay ? "true" : "false");
}

bool publicar(const Leitura& l, bool replay) {
  if (!mqtt.connected()) return false;
  char json[400];
  montarJson(l, replay, json, sizeof(json));
  bool ok = mqtt.publish(topicTelemetry, json, false, 1);  // QoS 1
  Serial.printf("%s %s\n", ok ? (replay ? "Reenviada:" : "Publicada:") : "Falha ao publicar:", json);
  return ok;
}

void conectarWifi() {
  if (WiFi.status() == WL_CONNECTED) return;
  Serial.print("Conectando ao Wi-Fi");
  WiFi.mode(WIFI_STA);
  WiFi.begin(WIFI_SSID, WIFI_PASS);
  uint32_t inicio = millis();
  while (WiFi.status() != WL_CONNECTED && millis() - inicio < 15000) {
    delay(250);
    Serial.print(".");
  }
  Serial.println(WiFi.status() == WL_CONNECTED ? " conectado." : " falhou (nova tentativa depois).");
}

void conectarMqtt() {
  if (mqtt.connected() || WiFi.status() != WL_CONNECTED) return;
  if (millis() - ultimaTentativaMqtt < 5000 && ultimaTentativaMqtt != 0) return;
  ultimaTentativaMqtt = millis();

  Serial.printf("Conectando ao broker %s... ", MQTT_HOST);
  // Last Will: se a conexão cair sem aviso (queda de energia), o broker publica "offline"
  mqtt.setWill(topicStatus, "offline", true, 1);
  if (mqtt.connect(DEVICE_KEY, MQTT_USER, MQTT_PASS)) {
    Serial.println("conectado.");
    mqtt.publish(topicStatus, "online", true, 1);
  } else {
    Serial.printf("falhou (erro %d, retorno %d).\n", mqtt.lastError(), mqtt.returnCode());
  }
}

Leitura ler() {
  Leitura l;
  l.ts = time(nullptr);
  l.seq = seq++;
  TempAndHumidity th = dht.getTempAndHumidity();
  bool falha = dht.getStatus() != DHTesp::ERROR_NONE;
  l.temperatura = falha ? NAN : th.temperature;
  l.umidade = falha ? NAN : th.humidity;
  l.agua = map(analogRead(PIN_NIVEL), 0, 4095, 0, 100);
  l.energia = digitalRead(PIN_ENERGIA) == HIGH;
  return l;
}

void atualizarAlarmeLocal(const Leitura& l) {
  bool temp = !isnan(l.temperatura) && (l.temperatura < TEMP_MIN_LOCAL || l.temperatura > TEMP_MAX_LOCAL);
  alarmeLocal = temp || isnan(l.temperatura) || l.agua < AGUA_MIN_LOCAL;
}

void tocarBuzzer() {
  // Bipe intermitente enquanto houver alarme local
  static uint32_t ultimo = 0;
  if (!alarmeLocal) {
    noTone(PIN_BUZZER);
    return;
  }
  if (millis() - ultimo > 1000) {
    ultimo = millis();
    tone(PIN_BUZZER, 2000, 200);
  }
}

void setup() {
  Serial.begin(115200);
  pinMode(PIN_LED, OUTPUT);
  pinMode(PIN_BUZZER, OUTPUT);
  pinMode(PIN_ENERGIA, INPUT_PULLUP);
  dht.setup(PIN_DHT, DHTesp::DHT22);

  snprintf(topicTelemetry, sizeof(topicTelemetry), "chocadeira/v1/%s/telemetry", DEVICE_KEY);
  snprintf(topicStatus, sizeof(topicStatus), "chocadeira/v1/%s/status", DEVICE_KEY);

  conectarWifi();
  configTime(0, 0, "pool.ntp.org", "time.google.com");  // horário em UTC

  // TESTE: aceita o certificado do broker sem verificação.
  // Na chocadeira real, use net.setCACert(...) com o certificado raiz do broker.
  net.setInsecure();
  mqtt.begin(MQTT_HOST, MQTT_PORT, net);
  mqtt.setKeepAlive(30);
  mqtt.setCleanSession(true);
  mqtt.setTimeout(5000);
}

void loop() {
  conectarWifi();
  conectarMqtt();
  mqtt.loop();
  digitalWrite(PIN_LED, mqtt.connected() ? HIGH : LOW);
  tocarBuzzer();

  if (millis() - ultimaLeitura >= INTERVALO_MS || ultimaLeitura == 0) {
    ultimaLeitura = millis();
    if (!relogioSincronizado()) {
      Serial.println("Aguardando sincronização do relógio (NTP)...");
      return;
    }
    Leitura l = ler();
    atualizarAlarmeLocal(l);
    if (!publicar(l, false)) {
      guardar(l);
      Serial.printf("Sem conexão: leitura guardada (%d na memória).\n", bufQtd);
    }
  }

  // Conexão de volta: reenvia uma leitura guardada por volta do loop
  if (bufQtd > 0 && mqtt.connected()) {
    if (publicar(buffer[bufInicio], true)) {
      bufInicio = (bufInicio + 1) % BUFFER_MAX;
      bufQtd--;
    }
  }

  delay(20);
}

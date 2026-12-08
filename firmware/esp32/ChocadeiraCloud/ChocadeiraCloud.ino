/*
 * Chocadeira Inteligente IFSertãoPB: firmware de instrumentação (ESP32 real)
 * Versão para o Arduino Cloud Editor.
 *
 *   DHT21 (AM2301)        GPIO 15  temperatura e umidade
 *   Sensor de nível/chuva GPIO 34  saída S analógica (precisa ser pino ADC1)
 *   Buzzer ativo          GPIO 23  HIGH = ligado (opcional)
 *   Botão BOOT da placa   GPIO 0   segurar 5 s = configurar o Wi-Fi de novo
 *
 * Ajuste dos sensores (calibração): fica salvo na placa e pode ser mudado pelo
 * celular, sem gravar o código de novo. Segure o BOOT por 5 s, conecte o celular
 * na rede "Chocadeira-XXXX" e toque em "Ajustar sensores".
 *
 * Wi-Fi: configurado pelo celular, sem gravar senha no código. Sem rede salva
 * (ou se a rede salva sumir), a placa cria a rede "Chocadeira-XXXX"; conecte o
 * celular nela, escolha a rede da casa e digite a senha. Fica salvo na placa.
 *
 * A senha do broker MQTT fica na aba "Secret" do editor (arduino_secrets.h).
 *
 * Bibliotecas: DHT sensor library (Adafruit), MQTT (Joël Gähwiler) e
 * WiFiManager (tzapu).
 */
#include <DHT.h>
#include <Preferences.h>
#include <MQTT.h>
#include <WiFi.h>
#include <WiFiClientSecure.h>
#include <WiFiManager.h>
#include <time.h>

#include "arduino_secrets.h"

// Dados que não são secretos
#define MQTT_HOST "ba9861c4.ala.eu-central-1.emqxsl.com"
#define MQTT_PORT 8883
// Código deste ESP32: o mesmo da etiqueta e do cadastro da chocadeira no site
#define DEVICE_KEY "chc-b8715a7e52fd"

// Dado secreto (preenchido na aba Secret)
#define MQTT_PASS SECRET_MQTT_PASS

const char* FW_VERSION = "1.4.0";

// ---------- Pinos ----------
#define DHT_PIN 15
#define DHTTYPE DHT21
#define WATER_PIN 34
#define BUZZER_PIN 23
#define BOOT_PIN 0  // botão BOOT da placa

// ---------- Tempos ----------
const uint32_t LEITURA_MS = 2000;      // leitura local dos sensores (mínimo para o DHT21)
const uint32_t PUBLICACAO_MS = 30000;  // envio periódico, mesmo sem variação
const uint32_t ENVIO_MIN_MS = 10000;   // envio antecipado quando a leitura muda (no máximo 1 a cada 10 s)
const float VARIACAO_TEMP_C = 0.2;     // mudanças que antecipam o envio
const float VARIACAO_UMID_PCT = 1.0;
const float VARIACAO_AGUA_PCT = 3.0;
const uint32_t DHT_VALIDADE_MS = 10000;  // leitura do DHT mais antiga que isso é tratada como falha

// ---------- Configuração do Wi-Fi pelo celular ----------
const uint32_t BOTAO_WIFI_MS = 5000;         // segurar o BOOT por 5 s abre a configuração
const uint32_t PORTAL_TEMPO_S = 300;         // configuração aberta por 5 min (quando já há rede salva)
const uint32_t REABRIR_PORTAL_MS = 600000;   // sem Wi-Fi por 10 min: reabre a configuração sozinha
const uint32_t NOVA_TENTATIVA_WIFI_MS = 30000;

// ---------- Ajuste fino (calibração) ----------
// Valores usados enquanto ninguém mudar o ajuste pelo celular.
// Medidos em 08/12/2026 comparando com o controlador STC-3028:
//   controlador 38,8 °C e 40/39 %  |  ESP32 sem ajuste 36,7 °C e 50/49 %
//   ajuste = controlador - ESP32 -> +2,1 °C e -10 %
const float AJUSTE_TEMP_PADRAO = 2.1;
const float AJUSTE_UMID_PADRAO = -10.0;
const float AJUSTE_TEMP_LIMITE = 10.0;  // aceita de -10 a +10 °C
const float AJUSTE_UMID_LIMITE = 30.0;  // aceita de -30 a +30 %

// Filtro: cada valor mostrado é a média das 3 leituras do meio entre as 5 últimas
// (10 s). Descarta picos isolados do DHT21 e deixa o número estável como o do controlador.
const int FILTRO_N = 5;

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
Preferences prefs;
WiFiManager wm;
WiFiClientSecure net;
char nomeRedeConfig[32];        // "Chocadeira-XXXX" (fim do código do dispositivo)
char textoPortal[320];
WiFiManagerParameter* infoPortal;
char textoLeitura[260];         // leitura atual mostrada na página de ajuste
char campoAjusteTemp[8];
char campoAjusteUmid[8];
WiFiManagerParameter* leituraPortal;
WiFiManagerParameter* paramAjusteTemp;
WiFiManagerParameter* paramAjusteUmid;
uint32_t semWifiDesde = 0;
uint32_t botaoDesde = 0;
MQTTClient mqtt(768);

char topicTelemetry[96];
char topicStatus[96];

// Estado atual dos sensores (já filtrados e com o ajuste)
float temperatura = NAN;
float umidade = NAN;
float temperaturaBruta = NAN;   // sem ajuste, só filtrada
float umidadeBruta = NAN;
float ajusteTemp = AJUSTE_TEMP_PADRAO;
float ajusteUmid = AJUSTE_UMID_PADRAO;
float filtroT[FILTRO_N], filtroH[FILTRO_N];
int filtroQtd = 0, filtroPos = 0;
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

// Média das leituras do meio (descarta a maior e a menor quando há 5)
float mediaFiltrada(const float* v, int n) {
  float o[FILTRO_N];
  for (int i = 0; i < n; i++) o[i] = v[i];
  for (int i = 1; i < n; i++) {  // ordenação simples (no máximo 5 valores)
    float x = o[i];
    int j = i - 1;
    while (j >= 0 && o[j] > x) { o[j + 1] = o[j]; j--; }
    o[j + 1] = x;
  }
  int ini = n >= 5 ? 1 : 0, fim = n >= 5 ? n - 1 : n;
  float soma = 0;
  for (int i = ini; i < fim; i++) soma += o[i];
  return soma / (fim - ini);
}

void aplicarAjuste() {
  if (isnan(temperaturaBruta)) return;
  temperatura = temperaturaBruta + ajusteTemp;
  umidade = constrain(umidadeBruta + ajusteUmid, 0.0, 100.0);
}

void atualizarTextoLeitura() {
  bool ok = millis() - ultimaLeituraDhtOk < DHT_VALIDADE_MS;
  if (!ok) {
    snprintf(textoLeitura, sizeof(textoLeitura),
             "<p><b>Ajuste dos sensores</b></p><p>Sensor sem leitura agora. Confira o cabo do sensor.</p>");
    return;
  }
  snprintf(textoLeitura, sizeof(textoLeitura),
           "<p><b>Ajuste dos sensores</b></p>"
           "<p>Leitura agora: <b>%.1f &deg;C</b> e <b>%.0f %%</b> (sem ajuste: %.1f &deg;C e %.0f %%).</p>"
           "<p>Ajuste = valor do controlador menos o valor sem ajuste. Ex.: 38,8 - 36,7 = 2,1</p>",
           temperatura, umidade, temperaturaBruta, umidadeBruta);
}

void atualizarSensores() {
  float t = dht.readTemperature();
  float h = dht.readHumidity();
  // Descarta leituras impossíveis e saltos bruscos de uma leitura só (ruído do cabo)
  bool valida = !isnan(t) && !isnan(h) && t > 0 && t < 60 && h >= 0 && h <= 100;
  static int saltos = 0;
  if (valida && filtroQtd >= 3 && !isnan(temperaturaBruta) &&
      (fabs(t - temperaturaBruta) > 3.0 || fabs(h - umidadeBruta) > 20.0)) {
    if (++saltos < 3) valida = false;  // três saltos seguidos = mudança real (porta aberta)
    else saltos = 0;
  } else if (valida) {
    saltos = 0;
  }
  if (valida) {
    filtroT[filtroPos] = t;
    filtroH[filtroPos] = h;
    filtroPos = (filtroPos + 1) % FILTRO_N;
    if (filtroQtd < FILTRO_N) filtroQtd++;
    temperaturaBruta = mediaFiltrada(filtroT, filtroQtd);
    umidadeBruta = mediaFiltrada(filtroH, filtroQtd);
    aplicarAjuste();
    ultimaLeituraDhtOk = millis();
  }
  atualizarTextoLeitura();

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
  if (millis() - ultimaLeituraDhtOk < DHT_VALIDADE_MS)
    Serial.printf("%.1f C (sem ajuste %.1f, ajuste %+.1f)\n", temperatura, temperaturaBruta, ajusteTemp);
  else Serial.println("Erro de leitura");
  Serial.print("Umidade: ");
  if (millis() - ultimaLeituraDhtOk < DHT_VALIDADE_MS)
    Serial.printf("%.1f %% (sem ajuste %.1f, ajuste %+.1f)\n", umidade, umidadeBruta, ajusteUmid);
  else Serial.println("Erro de leitura");
  Serial.printf("Leitura ADC: %d\n", leituraAgua);
  Serial.printf("Nivel estimado: %.1f %%\n", nivelAgua);
  Serial.printf("Alarme de agua: %s\n", alarmeAgua ? "ATIVO" : "DESLIGADO");
  Serial.printf("Alarme de temperatura: %s\n", alarmeTemperatura ? "ATIVO" : "DESLIGADO");
  Serial.printf("Wi-Fi: %s | Broker: %s | Guardadas: %d\n", WiFi.status() == WL_CONNECTED ? "ok" : "sem conexao",
                mqtt.connected() ? "ok" : "sem conexao", bufQtd);
}

// ============================== Ajuste salvo na placa ==============================

float lerNumero(const char* txt, float atual, float limite) {
  char b[12];
  strncpy(b, txt, sizeof(b) - 1);
  b[sizeof(b) - 1] = 0;
  for (char* c = b; *c; c++) if (*c == ',') *c = '.';  // aceita "2,1" e "2.1"
  char* fim;
  float v = strtof(b, &fim);
  if (fim == b || isnan(v) || fabs(v) > limite) return atual;
  return roundf(v * 10) / 10;
}

void carregarAjuste() {
  prefs.begin("ajuste", true);
  ajusteTemp = prefs.getFloat("temp", AJUSTE_TEMP_PADRAO);
  ajusteUmid = prefs.getFloat("umid", AJUSTE_UMID_PADRAO);
  prefs.end();
  Serial.printf("Ajuste dos sensores: temperatura %+.1f C, umidade %+.1f %%\n", ajusteTemp, ajusteUmid);
}

void salvarAjusteDoCelular() {
  ajusteTemp = lerNumero(paramAjusteTemp->getValue(), ajusteTemp, AJUSTE_TEMP_LIMITE);
  ajusteUmid = lerNumero(paramAjusteUmid->getValue(), ajusteUmid, AJUSTE_UMID_LIMITE);
  prefs.begin("ajuste", false);
  prefs.putFloat("temp", ajusteTemp);
  prefs.putFloat("umid", ajusteUmid);
  prefs.end();
  snprintf(campoAjusteTemp, sizeof(campoAjusteTemp), "%.1f", ajusteTemp);
  snprintf(campoAjusteUmid, sizeof(campoAjusteUmid), "%.1f", ajusteUmid);
  paramAjusteTemp->setValue(campoAjusteTemp, 6);
  paramAjusteUmid->setValue(campoAjusteUmid, 6);
  aplicarAjuste();
  atualizarTextoLeitura();
  tempEnviada = NAN;  // envia logo a leitura com o novo ajuste
  Serial.printf("Novo ajuste salvo pelo celular: temperatura %+.1f C, umidade %+.1f %%\n", ajusteTemp, ajusteUmid);
}

// ============================== Conexões ==============================

bool relogioSincronizado() { return time(nullptr) > 1700000000; }

// Abre a rede "Chocadeira-XXXX" para configurar o Wi-Fi pelo celular (não bloqueia)
void abrirConfiguracaoWifi(uint32_t tempoLimiteS) {
  if (wm.getConfigPortalActive()) return;
  Serial.printf("Configuracao do Wi-Fi aberta: conecte o celular na rede \"%s\".\n", nomeRedeConfig);
  wm.setConfigPortalTimeout(tempoLimiteS);
  wm.startConfigPortal(nomeRedeConfig);
  for (int i = 0; i < 2; i++) {  // dois bipes curtos
    digitalWrite(BUZZER_PIN, HIGH); delay(120);
    digitalWrite(BUZZER_PIN, LOW);  delay(120);
  }
}

void iniciarWifi() {
  const char* sufixo = strlen(DEVICE_KEY) > 4 ? DEVICE_KEY + strlen(DEVICE_KEY) - 4 : DEVICE_KEY;
  snprintf(nomeRedeConfig, sizeof(nomeRedeConfig), "Chocadeira-%s", sufixo);
  snprintf(textoPortal, sizeof(textoPortal),
           "<p>Codigo desta chocadeira: <b>%s</b></p>"
           "<p>Escolha a rede Wi-Fi do local (precisa ser de 2,4 GHz) e digite a senha.</p>",
           DEVICE_KEY);
  infoPortal = new WiFiManagerParameter(textoPortal);
  atualizarTextoLeitura();
  leituraPortal = new WiFiManagerParameter(textoLeitura);
  snprintf(campoAjusteTemp, sizeof(campoAjusteTemp), "%.1f", ajusteTemp);
  snprintf(campoAjusteUmid, sizeof(campoAjusteUmid), "%.1f", ajusteUmid);
  paramAjusteTemp = new WiFiManagerParameter("ajtemp", "Ajuste da temperatura (&deg;C)", campoAjusteTemp, 6,
                                             "type='number' step='0.1' min='-10' max='10' inputmode='decimal'");
  paramAjusteUmid = new WiFiManagerParameter("ajumid", "Ajuste da umidade (%)", campoAjusteUmid, 6,
                                             "type='number' step='0.1' min='-30' max='30' inputmode='decimal'");

  WiFi.mode(WIFI_STA);
  WiFi.setAutoReconnect(true);
  wm.setTitle("Chocadeira Inteligente");
  wm.addParameter(infoPortal);
  wm.addParameter(leituraPortal);
  wm.addParameter(paramAjusteTemp);
  wm.addParameter(paramAjusteUmid);
  wm.setParamsPage(true);  // ajuste em página própria: não precisa digitar a senha do Wi-Fi de novo
  wm.setCustomMenuHTML("<form action='/param' method='get'><button>Ajustar sensores</button></form><br/>");
  std::vector<const char*> menu = {"wifi", "custom"};
  wm.setMenu(menu);
  wm.setSaveParamsCallback(salvarAjusteDoCelular);
  wm.setConfigPortalBlocking(false);
  wm.setConnectTimeout(20);
  wm.setSaveConfigCallback([]() { Serial.println("Wi-Fi configurado pelo celular e salvo."); });

  // Sem rede salva: a configuração fica aberta até alguém configurar
  bool temRede = wm.getWiFiIsSaved();
  wm.setConfigPortalTimeout(temRede ? PORTAL_TEMPO_S : 0);
  Serial.println(temRede ? "Conectando ao Wi-Fi salvo..." : "Nenhum Wi-Fi salvo.");
  if (wm.autoConnect(nomeRedeConfig)) {
    Serial.printf("Wi-Fi conectado: %s\n", WiFi.SSID().c_str());
  } else {
    Serial.printf("Configuracao do Wi-Fi aberta: conecte o celular na rede \"%s\".\n", nomeRedeConfig);
  }
}

// Não bloqueia: o buzzer e as leituras continuam funcionando sem internet
void manterWifi() {
  wm.process();

  // Botão BOOT segurado por 5 s: configurar o Wi-Fi de novo
  if (digitalRead(BOOT_PIN) == LOW) {
    if (botaoDesde == 0) botaoDesde = millis();
    if (millis() - botaoDesde >= BOTAO_WIFI_MS) {
      botaoDesde = 0;
      abrirConfiguracaoWifi(PORTAL_TEMPO_S);
    }
  } else {
    botaoDesde = 0;
  }

  if (WiFi.status() == WL_CONNECTED) {
    semWifiDesde = 0;
    return;
  }
  if (semWifiDesde == 0) semWifiDesde = millis();
  if (wm.getConfigPortalActive()) return;

  // Rede salva fora do ar: tenta de novo a cada 30 s e, após 10 min, reabre a configuração
  if (millis() - semWifiDesde >= REABRIR_PORTAL_MS) {
    semWifiDesde = millis();
    abrirConfiguracaoWifi(PORTAL_TEMPO_S);
    return;
  }
  if (ultimaTentativaWifi == 0 || millis() - ultimaTentativaWifi >= NOVA_TENTATIVA_WIFI_MS) {
    ultimaTentativaWifi = millis();
    Serial.println("Tentando reconectar ao Wi-Fi salvo...");
    WiFi.begin();
  }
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
  carregarAjuste();

  snprintf(topicTelemetry, sizeof(topicTelemetry), "chocadeira/v1/%s/telemetry", DEVICE_KEY);
  snprintf(topicStatus, sizeof(topicStatus), "chocadeira/v1/%s/status", DEVICE_KEY);

  pinMode(BOOT_PIN, INPUT_PULLUP);
  iniciarWifi();
  configTime(0, 0, "pool.ntp.org", "time.google.com");  // horário em UTC

  // Conexão criptografada; a conferência do certificado do broker fica para depois dos testes
  net.setInsecure();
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

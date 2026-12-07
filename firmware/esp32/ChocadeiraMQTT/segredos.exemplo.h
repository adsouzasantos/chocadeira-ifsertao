/*
 * MODELO de configuração. Faça uma cópia deste arquivo com o nome "segredos.h"
 * na mesma pasta e preencha com os dados reais.
 *
 * O arquivo segredos.h NÃO vai para o GitHub (está no .gitignore), porque
 * contém senhas. Use senhas só com letras e números.
 */
#pragma once

// ---------- Wi-Fi do local da chocadeira ----------
#define WIFI_SSID "nome-da-rede"
#define WIFI_PASS "senha-do-wifi"

// ---------- Broker MQTT (EMQX Serverless) ----------
// "Address" na página Deployment Overview; porta MQTT over TLS: 8883
#define MQTT_HOST "seu-endereco.emqxsl.com"
#define MQTT_PORT 8883

// ---------- Dispositivo ----------
// Código do dispositivo: único para cada ESP32, gravado aqui e impresso na
// etiqueta da chocadeira. É o código que a pessoa digita ao cadastrar a
// chocadeira no site. O usuário no broker é o próprio código.
#define DEVICE_KEY "chc-000000000000"
#define MQTT_PASS "senha-do-dispositivo-no-broker"

// ---------- Certificado do broker ----------
// Na EMQX: Deployment Overview > CA Certificate (ícone de download).
// Abra o arquivo baixado no Bloco de Notas e cole TODO o conteúdo entre
// R"EOF( e )EOF", incluindo as linhas BEGIN e END.
// Se ficar vazio, a conexão continua criptografada, mas o ESP32 não confere
// a identidade do broker (aceitável só para testes).
static const char CA_CERT[] = R"EOF(
)EOF";

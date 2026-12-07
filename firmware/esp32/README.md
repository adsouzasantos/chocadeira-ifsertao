# Firmware do ESP32 real

Mesmo hardware e mesma calibração do firmware de teste com Blynk, agora enviando por MQTT para a plataforma.

| Componente | Pino |
| --- | --- |
| DHT21 (AM2301), temperatura e umidade | GPIO 15 |
| Sensor de nível de água (saída S analógica, calibração em 3 pontos) | GPIO 34 |
| Buzzer ativo (HIGH = ligado) | GPIO 23 |

O sensor de nível precisa ficar num pino ADC1 (GPIO 32 a 39). Os pinos ADC2, como o GPIO 2, não leem sinal
analógico com o Wi-Fi ligado.

Há duas versões do mesmo firmware: `ChocadeiraMQTT` (Arduino IDE, senhas em `segredos.h`) e `ChocadeiraCloud`
(Arduino Cloud Editor, senhas na aba **Secret**).

## Código do dispositivo

Cada ESP32 tem um código único no `DEVICE_KEY` (por exemplo `chc-b8715a7e52fd`). Grave o mesmo código numa etiqueta
na chocadeira: é ele que a pessoa digita ao cadastrar a chocadeira no site, e é o usuário da credencial no broker.
O código aparece no Monitor Serial quando a placa liga.

## Gravação

1. Arduino IDE com a placa **esp32 (Espressif)** e as bibliotecas **DHT sensor library** (Adafruit),
   **Adafruit Unified Sensor** e **MQTT** (Joël Gähwiler).
2. Na pasta `ChocadeiraMQTT`, copie `segredos.exemplo.h` para `segredos.h` e preencha Wi-Fi, endereço do broker,
   código do dispositivo, senha e certificado. O `segredos.h` não vai para o GitHub.
3. Abra `ChocadeiraMQTT.ino`, selecione **ESP32 Dev Module** e a porta COM e clique em **Carregar**.
4. Monitor Serial em 115200.

## Comportamento

- Leitura local a cada 2 s; envio para o site a cada 30 s, ou antes (no máximo a cada 10 s) quando a temperatura
  muda 0,2 °C, a umidade 1 ponto ou a água 3 pontos (QoS 1, horário via NTP).
- Ajuste fino: `TEMP_OFFSET_C` e `UMID_OFFSET_PCT` corrigem diferenças medidas contra um termômetro de referência.
- Buzzer: água com 20% ou menos (desliga em 23%) ou temperatura fora de 36,5 a 38,5 °C por mais de 2 minutos.
- DHT21 sem leitura válida por 10 s: envia `null`, e o site abre o alarme de falha de sensor.
- Sem internet: guarda até 120 leituras (cerca de 1 hora) e reenvia quando a conexão voltar.
- Last Will: se o ESP32 desligar sem aviso, o broker informa "offline" e o site abre o alarme de equipamento desconectado.

Compilado para ESP32 (núcleo Arduino 2.0.9): 67% da memória de programa, sem avisos.

# Firmware do ESP32: versão para o simulador Wokwi

Simula a instrumentação da chocadeira e publica no broker MQTT no formato do contrato v1.

| Componente no Wokwi | Pino | Representa |
| --- | --- | --- |
| DHT22 | GPIO 15 | Temperatura e umidade (clique no sensor para mudar os valores) |
| Potenciômetro | GPIO 34 | Sensor de nível de água (0 a 100%) |
| Buzzer | GPIO 13 | Alarme local |
| LED verde | GPIO 2 | Aceso quando conectado ao broker |
| Chave deslizante | GPIO 27 | Rede elétrica (ligada ao GND = sem energia, na bateria) |

## Como usar

1. Em <https://wokwi.com>, crie um projeto **ESP32** (Arduino).
2. Substitua o conteúdo de `sketch.ino` e `diagram.json` pelos arquivos desta pasta.
3. Crie o arquivo `libraries.txt` (botão **+** ao lado das abas, ou aba **Library Manager**) com o conteúdo desta pasta.
4. No início do `sketch.ino`, preencha `MQTT_HOST`, `DEVICE_KEY`, `MQTT_USER` e `MQTT_PASS`.
5. Clique em **Start simulation** e acompanhe o **Serial Monitor**.

## Testes sugeridos

- Temperatura do DHT22 acima de 37,8 °C por mais tempo que a confirmação configurada: alarme crítico no site.
- Potenciômetro abaixo de 20%: alarme de água imediato e buzzer.
- Pausar ou parar a simulação: após a tolerância (padrão 120 s), alarme de equipamento desconectado.

## Antes de gravar no ESP32 real

- Trocar `net.setInsecure()` por `net.setCACert(...)` com o certificado raiz do broker.
- Ajustar `INTERVALO_MS` para 30000 e conferir os pinos do circuito.
- Calibrar a conversão do sensor de nível conforme o modelo usado.

Compilado para ESP32 (núcleo Arduino 2.0.9, 67% da memória de programa) e testado no Wokwi com o broker EMQX Serverless.

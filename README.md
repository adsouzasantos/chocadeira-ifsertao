# Chocadeira Inteligente · IFSertãoPB

Plataforma web de **instrumentação e monitoramento de chocadeiras**, desenvolvida no projeto de extensão
"Chocadeira Automatizada: Tecnologia Social no Fortalecimento da Avicultura Familiar no Semiárido" (IFSertãoPB).

Esta versão contém somente a parte de instrumentação. O gerenciamento de ninhadas, o calendário e os relatórios de
eclosão foram retirados do escopo atual e poderão ser acrescentados depois sem alterar o que existe.

## O que a plataforma faz

| Funcionalidade | Situação |
| --- | --- |
| Cadastro, login, recuperação e alteração de senha, perfil | Implementado e testado |
| Cadastro de chocadeiras com o código do ESP32 (definido no firmware e informado no cadastro) | Implementado e testado |
| Entrada direta do EMQX no Supabase (sem serviço de ingestão ligado) | Implementado e testado |
| Painel geral ao vivo: chocadeiras, equipamentos online, alarmes ativos | Implementado e testado |
| Painel da chocadeira: temperatura, umidade, nível de água e conectividade em tempo real | Implementado e testado |
| Gráficos históricos (1 h, 6 h, 24 h, 7 dias, período personalizado), faixa e períodos em alarme | Implementado e testado |
| Limites de alarme por chocadeira, com faixas de referência (galinha: incubação e eclosão) | Implementado e testado |
| Alarmes: temperatura, umidade, água, falha de sensor, equipamento desconectado | Implementado e testado |
| Central de alarmes com reconhecimento, observação e histórico de 30 dias | Implementado e testado |
| Aviso na tela e notificação do navegador quando surge um alarme | Implementado e testado |
| Serviço de ingestão MQTT e simulador do ESP32 | Implementado e testado |
| Firmware do ESP32 para o simulador Wokwi (`firmware/wokwi`) | Implementado e testado de ponta a ponta (Wokwi → EMQX → ingestão → Supabase → site) |
| Firmware do ESP32 físico | Pendente: depende da pinagem e do tipo de sensor de nível |
| Notificações por e-mail e push com o site fechado | Próxima etapa |

## Arquitetura

```
ESP32 ──MQTT/TLS──▶ Broker (EMQX Serverless) ──▶ Serviço de ingestão (Node.js, sempre ligado)
                                                      │  service_role, funções RPC
                                                      ▼
                       Navegador ◀──Realtime── Supabase (Postgres + Auth + RLS)
                           ▲                          ▲
                           └──────── Next.js (Vercel) ┘
```

- **O equipamento controla, a nuvem supervisiona**: o controle térmico continua no STC-3028; a plataforma observa e alarma.
- A **lógica de alarmes fica no banco** (`public.ingest_reading`): atraso de confirmação configurável, histerese
  (0,2 °C na temperatura, 2 pontos na umidade, 5 pontos na água), registro do pior valor, encerramento automático.
- O **serviço de ingestão** só valida e repassa as mensagens. Ele também verifica a cada 30 s os equipamentos sem
  comunicação. Sessão MQTT persistente: o broker guarda as mensagens enquanto o serviço reinicia.
- O **site** recebe atualizações pelo Supabase Realtime e, como garantia em conexões instáveis, consulta de novo a
  cada 5 s.
- O **ESP32** lê os sensores a cada 2 s e envia a cada 30 s, ou antes (no máximo a cada 10 s) quando a temperatura
  muda 0,2 °C, a umidade 1 ponto ou a água 3 pontos. Assim o site acompanha mudanças rápidas sem encher o histórico.

## Estrutura

```
chocadeira-ifsertao/
├── apps/
│   ├── web/                   Site Next.js (Vercel)
│   │   └── src/
│   │       ├── app/(app)/     Painel, chocadeiras, limites, dispositivo, alarmes, perfil
│   │       ├── app/(auth)/    Login, cadastro e senha
│   │       └── components/instrumentation/   Indicadores, gráficos (ECharts), alarmes, tempo real
│   └── ingestor/              Serviço de ingestão MQTT e simulador do ESP32
├── packages/shared/           Contrato MQTT, validações (Zod), faixas de referência
├── supabase/
│   ├── migrations/            Banco, funções de ingestão e segurança (RLS)
│   └── tests/                 Testes automatizados do banco
└── docs/adr/                  Registro de decisões
```

## Contrato MQTT (versão 1)

| Tópico | Sentido | QoS | Retido | Conteúdo |
| --- | --- | --- | --- | --- |
| `chocadeira/v1/{device_key}/telemetry` | ESP32 → nuvem | 1 | não | Leitura a cada 30 s |
| `chocadeira/v1/{device_key}/status` | ESP32 → nuvem | 1 | sim | `online` ao conectar; `offline` como Last Will |
| `chocadeira/v1/{device_key}/event` | ESP32 → nuvem | 1 | não | Eventos locais (apenas registrados) |

```json
{
  "v": 1,
  "seq": 1024,
  "ts": "2026-11-13T20:00:00Z",
  "sensors": { "temperature_c": 37.52, "humidity_pct": 55.1, "water_level_pct": 80 },
  "diag": { "rssi": -67, "uptime_s": 86400, "fw": "1.0.0", "mains_power": true, "replay": false }
}
```

Regras: sensor com falha envia `null` (nunca 0); valores fora da faixa física são tratados como falha; `ts` vem do NTP
(relógio incoerente é substituído pelo horário de recebimento); leituras guardadas durante queda de rede são
reenviadas com `"replay": true` e entram no histórico sem gerar alarmes.

## Configuração passo a passo

### 1. Supabase (banco e login)

1. Crie um projeto em <https://supabase.com/dashboard> (região sugerida: São Paulo).
2. No **SQL Editor**, execute, em ordem de data, todos os arquivos de `supabase/migrations/`
   (fundação, instrumentação, entrada do EMQX e código do dispositivo). A migração da entrada do EMQX já ativa o
   `pg_cron` e agenda a verificação de comunicação (a cada 30 s) e a limpeza do histórico (diária).
3. Em **Authentication > URL Configuration**: Site URL `http://localhost:3000` e Redirect URL
   `http://localhost:3000/auth/callback` (depois, os equivalentes do domínio publicado).
4. Em **Project Settings > API**, anote a URL e a *publishable key* (site e EMQX). A *service_role key* só é usada
   pelo serviço de ingestão, se você optar por ele.

> O envio de e-mails padrão do Supabase é limitado a poucos e-mails por hora. Antes de abrir o cadastro ao público,
> configure um SMTP próprio (por exemplo, Resend). Em desenvolvimento, é possível desativar a confirmação de e-mail.

### 2. Broker MQTT (EMQX Serverless, gratuito)

> O plano gratuito da HiveMQ Cloud deixou de aparecer para contas novas (só Starter, pago após 15 dias). O projeto usa
> o EMQX Serverless: 1 milhão de minutos de sessão e 1 GB de tráfego por mês, sem cartão. Qualquer broker MQTT com
> TLS funciona sem alterar o código.

1. Em <https://www.emqx.com>, clique em **Start free** e crie um projeto.
2. No card **EMQX Broker**, clique em **New**, escolha **Serverless** e mantenha o **Spend Limit** em **0** (sem cobrança).
3. Em **Deployment Overview**, anote o **Address** e a porta **8883** (MQTT over TLS).
4. Em **Access Control > Authentication**, crie uma credencial para cada ESP32, com usuário igual ao código do
   dispositivo (`chc-...`, o mesmo `DEVICE_KEY` do firmware). Use senhas só com letras e números.
5. Recomendado: em **Access Control > Authorization**, limite cada dispositivo a `chocadeira/v1/{código}/#`.

#### Código do dispositivo

Cada ESP32 sai da montagem com o seu código gravado no firmware (`DEVICE_KEY`) e impresso numa etiqueta na
chocadeira. Ao cadastrar a chocadeira no site, a pessoa digita esse código; o banco recusa códigos repetidos. Para
gerar um código novo: `chc-` seguido de 12 caracteres aleatórios de 0 a 9 e a a f (por exemplo
`node -e "console.log('chc-'+require('crypto').randomBytes(6).toString('hex'))"`).

#### Entrada direta no Supabase (recomendado)

O EMQX entrega as mensagens ao banco sem nenhum serviço intermediário ligado:

1. No SQL Editor do Supabase, aplique as migrações e gere o token do webhook:
   `select private.rotate_webhook_token('emqx');` (o valor aparece uma única vez).
2. No EMQX, em **Data Integration > HTTP Server**, crie um conector com URL `https://<projeto>.supabase.co`, TLS
   ligado e os cabeçalhos `apikey` (publishable key do Supabase) e `x-webhook-token` (token do passo 1).
3. Crie a regra `SELECT topic, payload FROM "chocadeira/v1/+/telemetry", "chocadeira/v1/+/status"` com uma ação
   HTTP Server, método POST, caminho `/rest/v1/rpc/mqtt_webhook` e corpo vazio.

A verificação de equipamentos sem comunicação e a limpeza do histórico rodam no próprio banco (pg_cron). O serviço de
ingestão abaixo continua disponível como alternativa.

### 3. Serviço de ingestão (alternativa)

```bash
cp apps/ingestor/.env.example apps/ingestor/.env   # preencha broker e Supabase
npm install
npm run ingestor:build
npm run ingestor:start
```

Ele precisa ficar ligado o tempo todo. Opções: servidor do campus (com `systemd` ou `pm2`), Railway (plano Hobby) ou
um VPS. Na Railway: diretório raiz do repositório, comando de build `npm ci && npm run ingestor:build`, comando de
início `npm run ingestor:start`, variáveis do `.env` cadastradas no painel.

### 4. Site

```bash
cp apps/web/.env.example apps/web/.env.local   # URL, publishable key e endereço do broker
npm run dev
```

Na Vercel: importe o repositório, **Root Directory** `apps/web`, cadastre as variáveis `NEXT_PUBLIC_*` do
`.env.example` e atualize as URLs de redirecionamento no Supabase.

### 5. Testar sem o hardware (simulador)

Cadastre uma chocadeira no site informando um código de dispositivo, crie a credencial desse código no broker e rode:

```bash
# histórico das últimas 24 h (para os gráficos) e depois leituras a cada 30 s
npm run simulate -- --dispositivo chc-xxxxxxxxxxxx --usuario chc-xxxxxxxxxxxx --senha SENHA --historico 24
npm run simulate -- --dispositivo chc-xxxxxxxxxxxx --usuario chc-xxxxxxxxxxxx --senha SENHA

# cenários de alarme: calor, frio, umidade-baixa, agua, falha-sensor, queda (corta a conexão: Last Will)
npm run simulate -- --dispositivo chc-xxxxxxxxxxxx --usuario chc-xxxxxxxxxxxx --senha SENHA --cenario agua --intervalo 5
```

O endereço do broker é lido de `MQTT_URL` no `apps/ingestor/.env` (ou `--url`).

## Comandos

| Comando | Função |
| --- | --- |
| `npm run dev` / `npm run build` | Site em desenvolvimento / compilação de produção |
| `npm run ingestor:dev` | Serviço de ingestão com recarga automática |
| `npm run ingestor:build` / `npm run ingestor:start` | Compila / executa o serviço de ingestão |
| `npm run simulate -- ...` | Simulador do ESP32 |
| `npm run typecheck` | Verificação de tipos de todos os pacotes |
| `npm run test:db` | Migrações em Postgres temporário + testes do banco (requer PostgreSQL 15+ local) |

## Segurança

- O site usa somente a chave pública; todos os dados passam pelo RLS (cada usuário vê apenas a própria organização).
- Usuários não gravam telemetria nem alarmes: só alteram limites, nome do dispositivo e reconhecimento de alarmes.
- As funções de ingestão só são executáveis com a `service_role`, usada apenas pelo serviço de ingestão.
- Cada ESP32 tem credencial própria no broker, restrita aos seus tópicos; a senha não é guardada na plataforma.
- Mensagens são validadas (estrutura, tamanho, faixas físicas, dispositivo cadastrado) antes de chegar ao banco.

## Testes realizados nesta entrega

- **Banco** (`npm run test:db`): 23 verificações, entre elas atraso e histerese dos alarmes, oscilação breve sem
  alarme, pior valor, água sem atraso, falha de sensor, reenvio sem alarme, relógio incoerente, tempo limite de
  comunicação, Last Will, isolamento entre usuários e proteção dos campos exclusivos da ingestão.
- **Ponta a ponta**: Postgres + PostgREST (o mesmo componente de API do Supabase) + broker MQTT + serviço de
  ingestão + simulador + site no navegador: painel com dados reais, atualização automática, gráficos e períodos,
  limites com validação, cadastro de dispositivo, alarme de água com aviso na tela e contador no menu,
  reconhecimento com observação, queda de conexão com Last Will e alarme de equipamento desconectado. Sem erros no
  navegador.
- **Ingestão**: mensagens inválidas (JSON quebrado, versão errada, dispositivo desconhecido, valor fisicamente
  impossível) recusadas ou tratadas como falha de sensor, com registro.

Teste de campo inicial (16/11/2026): ESP32 simulado no Wokwi publicando no EMQX Serverless, serviço de ingestão local, Supabase e site na Vercel, com leituras exibidas no painel.

Ainda não testado: o ESP32 físico.
real com TLS e o ESP32 físico.

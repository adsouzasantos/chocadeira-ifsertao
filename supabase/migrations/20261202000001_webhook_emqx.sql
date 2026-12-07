-- =============================================================================
-- Entrada direta do broker MQTT (EMQX) no banco, sem o serviço de ingestão.
--
-- O EMQX Serverless chama, por uma regra com ação HTTP, a função
-- public.mqtt_webhook(topic, payload) pela API REST do Supabase. A chamada é
-- autenticada por um token exclusivo do webhook (cabeçalho x-webhook-token),
-- guardado só como hash; a chave secreta do Supabase não sai do Supabase.
--
-- A verificação de equipamentos sem comunicação e a limpeza do histórico
-- passam a ser agendadas com pg_cron, no próprio banco.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Tokens do webhook (somente o hash SHA-256 é armazenado)
-- -----------------------------------------------------------------------------
create table if not exists private.webhook_tokens (
  name        text primary key,
  token_hash  text not null,
  created_at  timestamptz not null default now()
);
alter table private.webhook_tokens enable row level security;
revoke all on private.webhook_tokens from public, anon, authenticated;

-- Gera (ou troca) o token de um webhook e devolve o valor uma única vez.
-- Uso no SQL Editor: select private.rotate_webhook_token('emqx');
create or replace function private.rotate_webhook_token(p_name text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_token text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
begin
  insert into private.webhook_tokens (name, token_hash)
  values (p_name, encode(sha256(convert_to(v_token, 'UTF8')), 'hex'))
  on conflict (name) do update set token_hash = excluded.token_hash, created_at = now();
  return v_token;
end;
$$;
revoke all on function private.rotate_webhook_token(text) from public, anon, authenticated;

-- -----------------------------------------------------------------------------
-- Converte um valor JSON em número somente se for numérico e plausível
-- -----------------------------------------------------------------------------
create or replace function private.json_num(p jsonb, p_min numeric, p_max numeric)
returns numeric
language sql
immutable
set search_path = ''
as $$
  select case
    when p is null or jsonb_typeof(p) <> 'number' then null
    when (p #>> '{}')::numeric between p_min and p_max then (p #>> '{}')::numeric
    else null
  end;
$$;

-- -----------------------------------------------------------------------------
-- Ponto de entrada do EMQX
--   topic   chocadeira/v1/{device_key}/{telemetry|status|event}
--   payload texto da mensagem MQTT (JSON da leitura, ou "online"/"offline")
-- Dados inválidos são recusados com accepted=false (sem erro HTTP), para o
-- broker não repetir a entrega; token inválido gera erro 401.
-- -----------------------------------------------------------------------------
create or replace function public.mqtt_webhook(topic text, payload text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_headers  json;
  v_token    text;
  v_match    text[];
  v_device   text;
  v_kind     text;
  v_json     jsonb;
  v_sensors  jsonb;
  v_diag     jsonb;
  v_status   text;
  v_ts       timestamptz;
  v_seq      integer;
  v_rssi     integer;
  v_fw       text;
  v_water    numeric;
begin
  -- Autenticação do webhook
  begin
    v_headers := nullif(current_setting('request.headers', true), '')::json;
  exception when others then
    v_headers := null;
  end;
  v_token := v_headers ->> 'x-webhook-token';
  if v_token is null or not exists (
    select 1 from private.webhook_tokens
    where token_hash = encode(sha256(convert_to(v_token, 'UTF8')), 'hex')
  ) then
    raise exception 'token do webhook ausente ou inválido' using errcode = '28000';
  end if;

  -- Tópico
  v_match := regexp_match(coalesce(topic, ''), '^chocadeira/v1/([a-z0-9-]{6,40})/(telemetry|status|event)$');
  if v_match is null then
    return jsonb_build_object('accepted', false, 'reason', 'invalid_topic');
  end if;
  v_device := v_match[1];
  v_kind := v_match[2];

  if payload is null or length(payload) > 4096 then
    return jsonb_build_object('accepted', false, 'reason', 'invalid_payload');
  end if;

  -- Eventos locais: apenas aceitos nesta versão
  if v_kind = 'event' then
    return jsonb_build_object('accepted', true, 'ignored', true);
  end if;

  -- Status: "online" / "offline" (texto simples ou {"status": "..."})
  if v_kind = 'status' then
    v_status := lower(trim(payload));
    if left(v_status, 1) = '{' then
      begin
        v_status := lower(payload::jsonb ->> 'status');
      exception when others then
        v_status := null;
      end;
    end if;
    if v_status = 'online' then
      return public.set_device_status(v_device, true);
    elsif v_status = 'offline' then
      return public.set_device_status(v_device, false);
    end if;
    return jsonb_build_object('accepted', false, 'reason', 'invalid_status');
  end if;

  -- Telemetria (contrato v1)
  begin
    v_json := payload::jsonb;
  exception when others then
    return jsonb_build_object('accepted', false, 'reason', 'invalid_json');
  end;
  if jsonb_typeof(v_json) <> 'object' or v_json -> 'v' is distinct from '1'::jsonb
     or jsonb_typeof(v_json -> 'sensors') is distinct from 'object' then
    return jsonb_build_object('accepted', false, 'reason', 'contract_mismatch');
  end if;
  v_sensors := v_json -> 'sensors';
  v_diag := coalesce(v_json -> 'diag', '{}'::jsonb);

  begin
    v_ts := (v_json ->> 'ts')::timestamptz;
  exception when others then
    v_ts := null;  -- ingest_reading usa o horário de recebimento
  end;

  v_seq := private.json_num(v_json -> 'seq', 0, 2147483647)::integer;
  v_rssi := private.json_num(v_diag -> 'rssi', -127, 0)::integer;
  v_fw := left(v_diag ->> 'fw', 32);
  v_water := private.json_num(v_sensors -> 'water_level_pct', 0, 100);

  return public.ingest_reading(
    p_device_key      => v_device,
    p_measured_at     => v_ts,
    p_temperature_c   => private.json_num(v_sensors -> 'temperature_c', -20, 80),
    p_humidity_pct    => private.json_num(v_sensors -> 'humidity_pct', 0, 100),
    p_water_level_pct => round(v_water)::integer,
    p_rssi            => v_rssi,
    p_seq             => v_seq,
    p_replay          => coalesce((v_diag ->> 'replay')::boolean, false),
    p_firmware        => v_fw,
    p_mains_power     => case when jsonb_typeof(v_diag -> 'mains_power') = 'boolean'
                              then (v_diag ->> 'mains_power')::boolean end
  );
end;
$$;

-- Chamada pela API REST com a chave publicável; a proteção é o token acima
revoke all on function public.mqtt_webhook(text, text) from public;
grant execute on function public.mqtt_webhook(text, text) to anon, service_role;
revoke all on function private.json_num(jsonb, numeric, numeric) from public, anon, authenticated;

-- -----------------------------------------------------------------------------
-- Agendamentos (pg_cron). Só roda onde a extensão existe (Supabase).
-- -----------------------------------------------------------------------------
do $do$
begin
  if not exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    raise notice 'pg_cron indisponível: agendamentos não criados';
    return;
  end if;

  create extension if not exists pg_cron;

  perform cron.unschedule(jobid) from cron.job
  where jobname in ('chocadeira-verifica-comunicacao', 'chocadeira-limpa-historico');

  -- Equipamentos sem comunicação: a cada 30 segundos
  perform cron.schedule('chocadeira-verifica-comunicacao', '30 seconds',
                        'select public.check_device_timeouts()');

  -- Histórico bruto com mais de 90 dias: todo dia às 03:17 (UTC)
  perform cron.schedule('chocadeira-limpa-historico', '17 3 * * *',
                        'select private.purge_old_telemetry(90)');
end
$do$;

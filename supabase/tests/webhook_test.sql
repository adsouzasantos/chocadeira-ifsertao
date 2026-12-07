-- Testes da entrada direta do EMQX (public.mqtt_webhook).
\set ON_ERROR_STOP on

insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000000e1', 'eva@exemplo.com', '{"full_name": "Eva"}');

create temporary table t_ctx (key text primary key, val text);
grant all on t_ctx to anon, authenticated, service_role;

set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000e1';
insert into public.incubators (organization_id, name, code)
select organization_id, 'Chocadeira webhook', 'W-1' from public.organization_members;
insert into public.devices (organization_id, incubator_id, label, device_key)
select i.organization_id, i.id, 'ESP32', 'chc-0a0b0c0d0e0f' from public.incubators i;
insert into t_ctx select 'device_key', device_key from public.devices;
insert into t_ctx select 'incubator', id::text from public.incubators;
reset role;

-- Token gerado pelo administrador (SQL Editor roda como postgres)
insert into t_ctx select 'token', private.rotate_webhook_token('emqx');

do $$
begin
  assert (select length(val) from t_ctx where key = 'token') = 64, 'token com tamanho inesperado';
  assert (select token_hash <> (select val from t_ctx where key = 'token') from private.webhook_tokens), 'token guardado sem hash';
  raise notice 'OK 1: token gerado e guardado apenas como hash';
end $$;

-- ===================== Chamadas como anon (chave publicável) =====================
set role anon;

-- 2. Sem token ou com token errado: recusado
do $$
begin
  begin
    perform public.mqtt_webhook('chocadeira/v1/chc-000000000000/telemetry', '{}');
    raise exception 'FALHA: chamada sem token aceita';
  exception when sqlstate '28000' then null;
  end;
  perform set_config('request.headers', '{"x-webhook-token": "errado"}', true);
  begin
    perform public.mqtt_webhook('chocadeira/v1/chc-000000000000/telemetry', '{}');
    raise exception 'FALHA: token errado aceito';
  exception when sqlstate '28000' then null;
  end;
  raise notice 'OK 2: chamadas sem token válido recusadas';
end $$;

-- 3. anon não acessa a ingestão nem os tokens diretamente
do $$
begin
  begin
    perform public.ingest_reading('chc-000000000000', now(), 37.5, 55, 80);
    raise exception 'FALHA: anon executou ingest_reading';
  exception when insufficient_privilege then null;
  end;
  begin
    perform count(*) from private.webhook_tokens;
    raise exception 'FALHA: anon leu os tokens';
  exception when insufficient_privilege then null;
  end;
  raise notice 'OK 3: anon só alcança o webhook';
end $$;

-- 4 a 8. Com token válido
do $$
declare
  k    text := (select val from t_ctx where key = 'device_key');
  inc  uuid := (select val::uuid from t_ctx where key = 'incubator');
  tok  text := (select val from t_ctx where key = 'token');
  ts   text := to_char(date_trunc('second', now()) at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"');
  r    jsonb;
begin
  perform set_config('request.headers', json_build_object('x-webhook-token', tok)::text, true);

  -- 4. Status online
  r := public.mqtt_webhook('chocadeira/v1/' || k || '/status', 'online');
  assert (r ->> 'accepted')::boolean, 'status online recusado: ' || r::text;
  raise notice 'OK 4: status online aceito';

  -- 5. Telemetria no formato do firmware
  r := public.mqtt_webhook('chocadeira/v1/' || k || '/telemetry',
    '{"v":1,"seq":7,"ts":"' || ts || '","sensors":{"temperature_c":37.46,"humidity_pct":54.2,"water_level_pct":81},'
    || '"diag":{"rssi":-61,"uptime_s":120,"fw":"1.1.0","replay":false}}');
  assert (r ->> 'accepted')::boolean, 'telemetria recusada: ' || r::text;
  raise notice 'OK 5: telemetria aceita';

  -- 6. Mesma sequência de novo: duplicada
  r := public.mqtt_webhook('chocadeira/v1/' || k || '/telemetry',
    '{"v":1,"seq":7,"ts":"' || ts || '","sensors":{"temperature_c":37.46,"humidity_pct":54.2,"water_level_pct":81}}');
  assert not (r ->> 'accepted')::boolean, 'leitura duplicada aceita';
  raise notice 'OK 6: leitura duplicada descartada (%)', r ->> 'reason';

  -- 7. Sensor com falha (null) e valor implausível viram null
  r := public.mqtt_webhook('chocadeira/v1/' || k || '/telemetry',
    '{"v":1,"seq":8,"sensors":{"temperature_c":null,"humidity_pct":150,"water_level_pct":40.6}}');
  assert (r ->> 'accepted')::boolean, 'leitura com falha de sensor recusada: ' || r::text;
  raise notice 'OK 7: falha de sensor aceita como null';

  -- 8. Entradas inválidas recusadas sem erro
  assert (public.mqtt_webhook('outro/topico', 'x') ->> 'reason') = 'invalid_topic', 'tópico inválido aceito';
  assert (public.mqtt_webhook('chocadeira/v1/' || k || '/telemetry', 'não é json') ->> 'reason') = 'invalid_json', 'JSON inválido aceito';
  assert (public.mqtt_webhook('chocadeira/v1/' || k || '/telemetry', '{"v":2,"sensors":{}}') ->> 'reason') = 'contract_mismatch', 'versão errada aceita';
  assert (public.mqtt_webhook('chocadeira/v1/chc-ffffffffffff/telemetry', '{"v":1,"sensors":{}}') ->> 'reason') = 'unknown_device', 'dispositivo desconhecido aceito';
  assert (public.mqtt_webhook('chocadeira/v1/' || k || '/status', 'talvez') ->> 'reason') = 'invalid_status', 'status inválido aceito';
  raise notice 'OK 8: entradas inválidas recusadas';
end $$;

reset role;

do $$
declare
  inc uuid := (select val::uuid from t_ctx where key = 'incubator');
begin
  assert (select count(*) from public.telemetry where incubator_id = inc) = 2, 'quantidade de leituras gravadas incorreta';
  assert (select temperature_c from public.telemetry where incubator_id = inc order by measured_at limit 1) = 37.46, 'temperatura gravada incorreta';
  assert (select humidity_pct is null and water_level_pct = 41 from public.telemetry where incubator_id = inc order by measured_at desc limit 1),
    'falha de sensor ou arredondamento gravados incorretamente';
  assert (select online and firmware_version = '1.1.0' from public.devices where incubator_id = inc), 'estado do dispositivo não atualizado';
  raise notice 'OK 9: leituras e estado do dispositivo gravados corretamente';
end $$;

-- 10. Last Will "offline" marca o dispositivo como desconectado
set role anon;
do $$
begin
  perform set_config('request.headers', json_build_object('x-webhook-token', (select val from t_ctx where key = 'token'))::text, true);
  perform public.mqtt_webhook('chocadeira/v1/' || (select val from t_ctx where key = 'device_key') || '/status', 'offline');
end $$;
reset role;
do $$
begin
  assert (select not online from public.devices), 'offline não registrado';
  raise notice 'OK 10: status offline registrado';
end $$;

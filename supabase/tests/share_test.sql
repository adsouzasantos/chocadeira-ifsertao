-- Testes do compartilhamento de chocadeira com visitantes (link somente leitura).
\set ON_ERROR_STOP on

insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000000d1', 'dona@exemplo.com',  '{"full_name": "Dona"}'),
  ('00000000-0000-0000-0000-0000000000e1', 'outro@exemplo.com', '{"full_name": "Outro"}');

create temporary table t_ctx (key text primary key, val text);
grant all on t_ctx to authenticated, anon;

-- Prepara: chocadeira com ESP32 e algumas leituras
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000d1';
do $$
declare
  org uuid := (select organization_id from public.organization_members);
  inc uuid;
begin
  inc := public.create_incubator_with_device(org, 'Chocadeira da Dona', 'CHOC-D', 'chc-d0d0d0d0d0d0', null, 60, 'texto interno', 'ESP32 D');
  insert into t_ctx values ('org', org::text), ('inc', inc::text);
end $$;
reset role;
select public.ingest_reading('chc-d0d0d0d0d0d0', now() - interval '20 minutes', 37.5, 55, 80, -50);
select public.ingest_reading('chc-d0d0d0d0d0d0', now() - interval '10 minutes', 37.6, 54, 78, -51);
select public.ingest_reading('chc-d0d0d0d0d0d0', now() - interval '1 minute', 37.7, 53, 77, -52);

-- 1. A dona cria um link
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000d1';
do $$
declare
  inc uuid := (select val::uuid from t_ctx where key = 'inc');
  s public.incubator_shares;
  s2 public.incubator_shares;
begin
  s := public.create_incubator_share(inc, '  Família  ', null);
  assert s.token ~ '^[0-9a-f]{64}$', 'token fora do formato';
  assert s.label = 'Família', 'nome do link não normalizado';
  assert s.expires_at is null, 'link sem prazo ganhou validade';
  s2 := public.create_incubator_share(inc, null, 24);
  assert s2.expires_at between now() + interval '23 hours' and now() + interval '25 hours', 'validade de 24 h errada';
  assert s2.token <> s.token, 'tokens repetidos';
  assert (select count(*) from public.incubator_shares) = 2, 'dona não vê os próprios links';
  insert into t_ctx values ('token', s.token), ('share', s.id::text), ('token24', s2.token);
  begin
    perform public.create_incubator_share(inc, null, 0);
    raise exception 'FALHA: validade zero aceita';
  exception when invalid_parameter_value then null;
  end;
  begin
    insert into public.incubator_shares (organization_id, incubator_id, token)
      values ((select val::uuid from t_ctx where key = 'org'), inc, repeat('a', 64));
    raise exception 'FALHA: inserção direta permitida (token escolhido pelo usuário)';
  exception when insufficient_privilege then null;
  end;
  raise notice 'OK 1: dona cria links com token aleatório; inserção direta bloqueada';
end $$;

-- 2. Visitante sem login vê a chocadeira, sem dados internos
reset role;
set role anon;
set request.jwt.claim.sub = '';
do $$
declare
  tok text := (select val from t_ctx where key = 'token');
  r jsonb;
begin
  r := public.shared_incubator(tok);
  assert r is not null, 'link válido não abriu';
  assert r -> 'incubator' ->> 'name' = 'Chocadeira da Dona', 'nome da chocadeira ausente';
  assert (r -> 'device' ->> 'last_temperature_c')::numeric = 37.7, 'temperatura atual errada';
  assert (r -> 'settings' ->> 'temp_min_c') is not null, 'limites ausentes';
  assert r::text not like '%chc-d0d0d0d0d0d0%', 'código do ESP32 exposto ao visitante';
  assert r::text not like '%' || (select val from t_ctx where key = 'org') || '%', 'organização exposta';
  assert r::text not like '%' || (select val from t_ctx where key = 'inc') || '%', 'id da chocadeira exposto';
  assert r::text not like '%texto interno%', 'descrição interna exposta';
  assert r::text not like '%' || tok || '%', 'token devolvido na resposta';
  raise notice 'OK 2: visitante vê leituras e limites, sem código do ESP32, ids ou descrição';
end $$;

-- 3. Visitante vê o histórico, com intervalo limitado
do $$
declare
  tok text := (select val from t_ctx where key = 'token');
  r jsonb;
begin
  r := public.shared_incubator_history(tok, now() - interval '1 hour', now(), 60);
  assert jsonb_array_length(r -> 'series') >= 1, 'histórico vazio';
  assert r ? 'alarms', 'lista de alarmes ausente no histórico';
  begin
    perform public.shared_incubator_history(tok, now() - interval '40 days', now());
    raise exception 'FALHA: intervalo de 40 dias aceito';
  exception when invalid_parameter_value then null;
  end;
  raise notice 'OK 3: histórico liberado ao visitante, até 31 dias';
end $$;

-- 4. Visitante não acessa tabelas nem cria links; token errado não abre nada
do $$
declare
  n integer;
begin
  begin
    select count(*) into n from public.incubator_shares;
    raise exception 'FALHA: visitante leu a tabela de links';
  exception when insufficient_privilege then null;
  end;
  -- Sem permissão na tabela ou zero linhas pelo RLS: os dois bloqueiam
  begin
    select count(*) into n from public.incubators;
    assert n = 0, 'visitante viu chocadeiras pela tabela';
  exception when insufficient_privilege then null;
  end;
  begin
    select count(*) into n from public.telemetry;
    assert n = 0, 'visitante viu leituras pela tabela';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.create_incubator_share((select val::uuid from t_ctx where key = 'inc'));
    raise exception 'FALHA: visitante criou link';
  exception when insufficient_privilege then null;
  end;
  assert public.shared_incubator(repeat('0', 64)) is null, 'token inexistente abriu';
  assert public.shared_incubator('abc') is null, 'token malformado abriu';
  assert public.shared_incubator(upper((select val from t_ctx where key = 'token'))) is null, 'token em maiúsculas abriu';
  assert public.shared_incubator_history(repeat('0', 64), now() - interval '1 hour', now()) is null, 'histórico abriu com token inexistente';
  raise notice 'OK 4: visitante não lê tabelas nem cria links; token errado não abre';
end $$;

-- 5. Outro usuário não vê, não cria e não desativa links da dona
reset role;
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000e1';
do $$
begin
  assert (select count(*) from public.incubator_shares) = 0, 'outro usuário viu links alheios';
  begin
    perform public.create_incubator_share((select val::uuid from t_ctx where key = 'inc'));
    raise exception 'FALHA: outro usuário criou link';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.revoke_incubator_share((select val::uuid from t_ctx where key = 'share'));
    raise exception 'FALHA: outro usuário desativou link';
  exception when insufficient_privilege then null;
  end;
  raise notice 'OK 5: outro usuário não vê, não cria e não desativa links alheios';
end $$;

-- 6. Visita é registrada; link desativado deixa de abrir na hora
reset role;
do $$
begin
  assert (select view_count from public.incubator_shares where id = (select val::uuid from t_ctx where key = 'share')) = 1,
    'visita não registrada (ou registrada a cada consulta)';
end $$;
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000d1';
select public.revoke_incubator_share((select val::uuid from t_ctx where key = 'share'));
reset role;
set role anon;
do $$
begin
  assert public.shared_incubator((select val from t_ctx where key = 'token')) is null, 'link desativado ainda abre';
  assert public.shared_incubator((select val from t_ctx where key = 'token24')) is not null, 'outro link foi afetado';
  raise notice 'OK 6: visita registrada uma vez por minuto; link desativado não abre mais';
end $$;

-- 7. Link vencido não abre; apagar a chocadeira apaga os links
reset role;
update public.incubator_shares set expires_at = now() - interval '1 second'
  where token = (select val from t_ctx where key = 'token24');
set role anon;
do $$
begin
  assert public.shared_incubator((select val from t_ctx where key = 'token24')) is null, 'link vencido ainda abre';
  raise notice 'OK 7a: link vencido não abre';
end $$;
reset role;
delete from public.incubators where id = (select val::uuid from t_ctx where key = 'inc');
do $$
begin
  assert (select count(*) from public.incubator_shares) = 0, 'links sobraram após apagar a chocadeira';
  raise notice 'OK 7b: links apagados junto com a chocadeira';
end $$;

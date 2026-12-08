-- Testes das ninhadas (calendário de incubação).
\set ON_ERROR_STOP on

insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000000a1', 'dona@exemplo.com',  '{"full_name": "Dona"}'),
  ('00000000-0000-0000-0000-0000000000b1', 'outro@exemplo.com', '{"full_name": "Outro"}'),
  ('00000000-0000-0000-0000-0000000000c1', 'leitor@exemplo.com', '{"full_name": "Leitor"}');

create temporary table t_ctx (key text primary key, val text);
grant all on t_ctx to authenticated, anon;

set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000a1';
do $$
declare
  org uuid := (select organization_id from public.organization_members);
  inc uuid;
begin
  inc := public.create_incubator_with_device(org, 'Chocadeira da Dona', 'CHOC-A', 'chc-a0a0a0a0a0a0', null, 60, null, 'ESP32 A');
  insert into t_ctx values ('org', org::text), ('inc', inc::text);
end $$;
reset role;
-- O leitor entra na organização da dona como "viewer"
insert into public.organization_members (organization_id, user_id, role)
  select val::uuid, '00000000-0000-0000-0000-0000000000c1', 'viewer' from t_ctx where key = 'org';

-- 1. A dona inicia uma ninhada; não pode haver duas em andamento
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000a1';
do $$
declare
  inc uuid := (select val::uuid from t_ctx where key = 'inc');
  b public.batches;
begin
  b := public.create_batch(inc, 'galinha', (now() at time zone 'America/Fortaleza')::date - 5, 30, '  Dezembro  ');
  assert b.status = 'active' and b.label = 'Dezembro' and b.egg_count = 30, 'ninhada criada errada';
  assert b.organization_id = (select val::uuid from t_ctx where key = 'org'), 'organização errada';
  insert into t_ctx values ('batch', b.id::text);
  begin
    perform public.create_batch(inc, 'pato', (now() at time zone 'America/Fortaleza')::date, 10);
    raise exception 'FALHA: duas ninhadas em andamento';
  exception when unique_violation then null;
  end;
  begin
    perform public.create_batch(inc, 'avestruz', (now() at time zone 'America/Fortaleza')::date, 10);
    raise exception 'FALHA: espécie inválida aceita';
  exception when invalid_parameter_value then null;
  end;
  begin
    insert into public.batches (organization_id, incubator_id, species, started_on, egg_count)
      values (b.organization_id, inc, 'pato', current_date, 5);
    raise exception 'FALHA: inserção direta permitida';
  exception when insufficient_privilege then null;
  end;
  raise notice 'OK 1: ninhada criada; segunda em andamento, espécie inválida e inserção direta bloqueadas';
end $$;

-- 2. Datas e quantidades fora do permitido
do $$
declare
  b uuid := (select val::uuid from t_ctx where key = 'batch');
  hoje date := (now() at time zone 'America/Fortaleza')::date;
begin
  begin
    perform public.update_batch(b, 'galinha', hoje - 90, 30);
    raise exception 'FALHA: início há 90 dias aceito';
  exception when invalid_parameter_value then null;
  end;
  begin
    perform public.update_batch(b, 'galinha', hoje, 0);
    raise exception 'FALHA: zero ovos aceito';
  exception when invalid_parameter_value then null;
  end;
  perform public.update_batch(b, 'codorna', hoje - 3, 40, null);
  assert (select species from public.batches where id = b) = 'codorna', 'correção não salvou';
  perform public.update_batch(b, 'galinha', hoje - 5, 30, 'Dezembro');
  raise notice 'OK 2: correção da ninhada valida datas e quantidade';
end $$;

-- 3. Tarefas marcadas
do $$
declare
  b uuid := (select val::uuid from t_ctx where key = 'batch');
begin
  perform public.set_batch_check(b, 0, 'ovos', true);
  perform public.set_batch_check(b, 0, 'ovos', true);
  perform public.set_batch_check(b, 5, 'conferir', true);
  assert (select count(*) from public.batch_checks where batch_id = b) = 2, 'tarefas não registradas';
  perform public.set_batch_check(b, 5, 'conferir', false);
  assert (select count(*) from public.batch_checks where batch_id = b) = 1, 'tarefa não desmarcada';
  begin
    perform public.set_batch_check(b, 5, 'Nada Válido!', true);
    raise exception 'FALHA: chave de tarefa inválida aceita';
  exception when invalid_parameter_value then null;
  end;
  raise notice 'OK 3: marcar e desmarcar tarefas';
end $$;

-- 4. Outra conta e o leitor não veem ou não alteram
set request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000b1';
do $$
declare
  b uuid := (select val::uuid from t_ctx where key = 'batch');
  inc uuid := (select val::uuid from t_ctx where key = 'inc');
begin
  assert (select count(*) from public.batches) = 0, 'outra conta vê a ninhada';
  assert (select count(*) from public.batch_checks) = 0, 'outra conta vê as tarefas';
  begin
    perform public.finish_batch(b, 10);
    raise exception 'FALHA: outra conta encerrou a ninhada';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.create_batch(inc, 'pato', current_date, 10);
    raise exception 'FALHA: outra conta criou ninhada';
  exception when insufficient_privilege then null;
  end;
  raise notice 'OK 4a: outra conta não vê nem altera';
end $$;
set request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000c1';
do $$
declare
  b uuid := (select val::uuid from t_ctx where key = 'batch');
begin
  assert (select count(*) from public.batches) = 1, 'leitor não vê a ninhada';
  begin
    perform public.set_batch_check(b, 1, 'agua', true);
    raise exception 'FALHA: leitor marcou tarefa';
  exception when insufficient_privilege then null;
  end;
  raise notice 'OK 4b: leitor vê, mas não altera';
end $$;

-- 5. Visitante pelo link vê a ninhada em andamento (sem ids)
set request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000a1';
do $$
declare
  inc uuid := (select val::uuid from t_ctx where key = 'inc');
begin
  insert into t_ctx values ('token', (public.create_incubator_share(inc, null, null)).token);
end $$;
reset role;
set role anon;
set request.jwt.claim.sub = '';
do $$
declare
  r jsonb := public.shared_incubator((select val from t_ctx where key = 'token'));
begin
  assert r -> 'batch' ->> 'species' = 'galinha', 'visitante não vê a ninhada';
  assert (r -> 'batch' ->> 'egg_count')::int = 30, 'quantidade de ovos ausente';
  assert r::text not like '%' || (select val from t_ctx where key = 'batch') || '%', 'id da ninhada exposto';
  begin
    perform count(*) from public.batches;
    raise exception 'FALHA: visitante leu a tabela';
  exception when insufficient_privilege then null;
  end;
  raise notice 'OK 5: visitante vê espécie, início e ovos';
end $$;

-- 6. Encerrar com resultado; números impossíveis recusados; reabrir e excluir
reset role;
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000a1';
do $$
declare
  b uuid := (select val::uuid from t_ctx where key = 'batch');
  inc uuid := (select val::uuid from t_ctx where key = 'inc');
  r public.batches;
  b2 public.batches;
begin
  begin
    perform public.finish_batch(b, 25, 10);
    raise exception 'FALHA: nascidos + inférteis acima do total';
  exception when invalid_parameter_value then null;
  end;
  r := public.finish_batch(b, 24, 3, 'Boa ninhada');
  assert r.status = 'finished' and r.hatched_count = 24 and r.infertile_count = 3, 'resultado não salvo';
  assert r.finished_on is not null, 'data de encerramento ausente';
  b2 := public.create_batch(inc, 'pato', (now() at time zone 'America/Fortaleza')::date, 12);
  begin
    perform public.reopen_batch(b);
    raise exception 'FALHA: reabriu com outra em andamento';
  exception when unique_violation then null;
  end;
  perform public.cancel_batch(b2.id, 'Faltou energia');
  assert (select status from public.batches where id = b2.id) = 'cancelled', 'cancelamento falhou';
  r := public.reopen_batch(b);
  assert r.status = 'active' and r.hatched_count is null, 'reabrir falhou';
  perform public.delete_batch(b2.id);
  assert not exists (select 1 from public.batches where id = b2.id), 'exclusão falhou';
  raise notice 'OK 6: encerrar, cancelar, reabrir e excluir';
end $$;

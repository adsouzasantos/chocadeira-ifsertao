-- Testes do cadastro com o código do ESP32 informado pelo usuário.
\set ON_ERROR_STOP on

insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000000f1', 'fabi@exemplo.com', '{"full_name": "Fabi"}'),
  ('00000000-0000-0000-0000-0000000000f2', 'gil@exemplo.com',  '{"full_name": "Gil"}');

create temporary table t_ctx (key text primary key, val text);
grant all on t_ctx to authenticated;

set role authenticated;

-- 1. Fabi cadastra chocadeira e dispositivo juntos
set request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000f1';
do $$
declare
  org uuid := (select organization_id from public.organization_members);
  inc uuid;
begin
  inc := public.create_incubator_with_device(org, 'Chocadeira A', 'CHOC-A', '  CHC-AAAA11112222 ', null, 60, null, 'ESP32 A');
  insert into t_ctx values ('org_f', org::text), ('inc_a', inc::text);
  assert (select device_key from public.devices where incubator_id = inc) = 'chc-aaaa11112222', 'código não normalizado';
  assert (select label from public.devices where incubator_id = inc) = 'ESP32 A', 'nome do dispositivo não gravado';
  assert exists (select 1 from public.alarm_settings where incubator_id = inc), 'limites padrão não criados';
  raise notice 'OK 1: chocadeira e dispositivo cadastrados juntos, código normalizado';
end $$;

-- 2. Código inválido: nada é criado
do $$
declare
  org uuid := (select val::uuid from t_ctx where key = 'org_f');
begin
  begin
    perform public.create_incubator_with_device(org, 'Chocadeira B', 'CHOC-B', 'abc');
    raise exception 'FALHA: código curto aceito';
  exception when invalid_parameter_value then null;
  end;
  begin
    perform public.create_incubator_with_device(org, 'Chocadeira B', 'CHOC-B', 'chc_com espaço');
    raise exception 'FALHA: código com caracteres inválidos aceito';
  exception when invalid_parameter_value then null;
  end;
  assert not exists (select 1 from public.incubators where code = 'CHOC-B'), 'chocadeira criada com código inválido';
  raise notice 'OK 2: código inválido recusado sem criar a chocadeira';
end $$;

-- 3. Gil não consegue usar o código já cadastrado por Fabi, e nada fica pela metade
set request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000f2';
do $$
declare
  org uuid := (select organization_id from public.organization_members);
  v_constraint text;
begin
  begin
    perform public.create_incubator_with_device(org, 'Chocadeira do Gil', 'CHOC-G', 'chc-aaaa11112222');
    raise exception 'FALHA: código repetido aceito';
  exception when unique_violation then
    get stacked diagnostics v_constraint = constraint_name;
    assert v_constraint = 'devices_device_key_key', 'restrição inesperada: ' || coalesce(v_constraint, '?');
  end;
  assert not exists (select 1 from public.incubators where code = 'CHOC-G'), 'chocadeira ficou criada sem dispositivo';
  raise notice 'OK 3: código já usado em outra organização recusado, sem cadastro pela metade';
end $$;

-- 4. Gil não cria chocadeira na organização de Fabi
do $$
begin
  begin
    perform public.create_incubator_with_device((select val::uuid from t_ctx where key = 'org_f'), 'Invasora', 'INV', 'chc-bbbb11112222');
    raise exception 'FALHA: chocadeira criada em organização alheia';
  exception when insufficient_privilege then null;
  end;
  raise notice 'OK 4: cadastro em organização alheia bloqueado';
end $$;

-- 5. Chocadeira existente sem dispositivo recebe o código pela tabela
set request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000f1';
do $$
declare
  org uuid := (select val::uuid from t_ctx where key = 'org_f');
  inc uuid;
begin
  insert into public.incubators (organization_id, name, code) values (org, 'Chocadeira C', 'CHOC-C') returning id into inc;
  insert into public.devices (organization_id, incubator_id, device_key) values (org, inc, 'chc-cccc11112222');
  assert (select count(*) from public.devices) = 2, 'dispositivo não vinculado';
  begin
    insert into public.devices (organization_id, incubator_id, device_key) values (org, inc, 'chc-dddd11112222');
    raise exception 'FALHA: segundo dispositivo na mesma chocadeira';
  exception when unique_violation then null;
  end;
  begin
    insert into public.devices (organization_id, device_key) values (org, null);
    raise exception 'FALHA: dispositivo sem código aceito';
  exception when not_null_violation then null;
  end;
  raise notice 'OK 5: vínculo posterior com código, uma chocadeira por dispositivo e código obrigatório';
end $$;

-- 6. Excluir a chocadeira libera o código do ESP32 para uma chocadeira nova
do $$
declare
  org uuid := (select val::uuid from t_ctx where key = 'org_f');
  inc uuid;
begin
  delete from public.incubators where id = (select val::uuid from t_ctx where key = 'inc_a');
  assert not exists (select 1 from public.devices where device_key = 'chc-aaaa11112222'), 'dispositivo ficou órfão';
  inc := public.create_incubator_with_device(org, 'Chocadeira A (nova)', 'CHOC-A2', 'chc-aaaa11112222');
  assert (select incubator_id from public.devices where device_key = 'chc-aaaa11112222') = inc, 'código não reaproveitado';
  raise notice 'OK 6: excluir a chocadeira libera o código para outra';
end $$;

reset role;

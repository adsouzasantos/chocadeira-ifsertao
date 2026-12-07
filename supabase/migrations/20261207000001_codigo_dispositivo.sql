-- =============================================================================
-- Código do dispositivo definido no ESP32
--
-- Antes, a plataforma gerava o identificador (device_key) ao cadastrar o
-- dispositivo. Agora cada ESP32 já sai com o seu código gravado no firmware
-- (e na etiqueta da chocadeira), e quem cadastra a chocadeira informa esse
-- código. O banco continua garantindo que um código só pertença a uma
-- chocadeira.
-- =============================================================================

-- O código passa a ser sempre informado
alter table public.devices alter column device_key drop default;

comment on column public.devices.device_key is
  'Código do ESP32, definido no firmware e informado no cadastro. Usado como client id, usuário no broker e segmento do tópico MQTT: chocadeira/v1/{device_key}/...';

-- Usuários (proprietários e operadores, pela política de inserção) informam o código
grant insert (organization_id, incubator_id, label, device_key) on public.devices to authenticated;

-- -----------------------------------------------------------------------------
-- Cadastro da chocadeira junto com o dispositivo, numa única transação:
-- se o código do ESP32 for inválido ou já estiver em uso, a chocadeira também
-- não é criada. Roda com as permissões de quem chama (RLS aplicado).
-- -----------------------------------------------------------------------------
create or replace function public.create_incubator_with_device(
  p_organization_id uuid,
  p_name            text,
  p_code            text,
  p_device_key      text,
  p_model           text default null,
  p_egg_capacity    integer default null,
  p_description     text default null,
  p_device_label    text default null
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_incubator uuid;
  v_key       text := lower(trim(p_device_key));
begin
  if v_key is null or v_key !~ '^[a-z0-9-]{6,40}$' then
    raise exception 'código do dispositivo inválido' using errcode = '22023', hint = 'device_key_invalid';
  end if;

  insert into public.incubators (organization_id, name, code, model, egg_capacity, description)
  values (p_organization_id, p_name, p_code, p_model, p_egg_capacity, p_description)
  returning id into v_incubator;

  insert into public.devices (organization_id, incubator_id, device_key, label)
  values (p_organization_id, v_incubator, v_key, nullif(trim(p_device_label), ''));

  return v_incubator;
end;
$$;

revoke all on function public.create_incubator_with_device(uuid, text, text, text, text, integer, text, text) from public, anon;
grant execute on function public.create_incubator_with_device(uuid, text, text, text, text, integer, text, text) to authenticated;

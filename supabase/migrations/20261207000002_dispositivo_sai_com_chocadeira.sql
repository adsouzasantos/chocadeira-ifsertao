-- =============================================================================
-- Ao excluir uma chocadeira, o dispositivo dela também é excluído
--
-- Antes, o vínculo era "on delete set null": a chocadeira sumia, mas o
-- registro do ESP32 ficava órfão e continuava ocupando o código. Como agora o
-- código vem gravado no ESP32, isso impedia cadastrar a mesma placa numa
-- chocadeira nova ("código já cadastrado"). O histórico de leituras e alarmes
-- já era apagado junto com a chocadeira, então nada se perde.
-- =============================================================================

do $$
declare
  v_constraint text;
begin
  select con.conname into v_constraint
  from pg_constraint con
  join pg_attribute att on att.attrelid = con.conrelid and att.attnum = any (con.conkey)
  where con.conrelid = 'public.devices'::regclass
    and con.contype = 'f'
    and att.attname = 'incubator_id';

  if v_constraint is not null then
    execute format('alter table public.devices drop constraint %I', v_constraint);
  end if;
end $$;

alter table public.devices
  add constraint devices_incubator_id_fkey
  foreign key (incubator_id) references public.incubators (id) on delete cascade;

-- Libera os códigos que ficaram presos em dispositivos sem chocadeira
delete from public.devices where incubator_id is null;

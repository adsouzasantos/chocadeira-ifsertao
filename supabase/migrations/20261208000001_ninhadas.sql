-- =============================================================================
-- Ninhadas: acompanhamento de cada incubação, do dia em que os ovos entram
-- até o registro de quantos nasceram.
--
-- A espécie define o calendário (dias, fases, tarefas), que fica no código do
-- site (packages/shared/src/incubation.ts). O banco guarda a ninhada, as
-- tarefas marcadas como feitas e o resultado.
--
-- Leitura: membros da organização. Escrita: somente pelas funções abaixo,
-- para proprietários e operadores. Só pode haver uma ninhada em andamento
-- por chocadeira.
-- =============================================================================

create table public.batches (
  id               uuid primary key default gen_random_uuid(),
  organization_id  uuid not null references public.organizations (id) on delete cascade,
  incubator_id     uuid not null references public.incubators (id) on delete cascade,
  species          text not null
                   check (species in ('galinha', 'codorna', 'pato', 'pato-crioulo', 'angola', 'peru', 'ganso')),
  label            text check (label is null or char_length(btrim(label)) between 1 and 60),
  -- dia 0 da incubação (dia em que os ovos entraram), no fuso do semiárido
  started_on       date not null,
  egg_count        integer not null check (egg_count between 1 and 10000),
  status           text not null default 'active' check (status in ('active', 'finished', 'cancelled')),
  hatched_count    integer check (hatched_count is null or hatched_count >= 0),
  -- ovos claros (inférteis) retirados na ovoscopia; opcional
  infertile_count  integer check (infertile_count is null or infertile_count >= 0),
  notes            text check (notes is null or char_length(notes) <= 1000),
  finished_on      date,
  created_by       uuid references auth.users (id) on delete set null default auth.uid(),
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  constraint batches_counts check (coalesce(hatched_count, 0) + coalesce(infertile_count, 0) <= egg_count),
  constraint batches_finished check ((status = 'finished') = (hatched_count is not null)),
  constraint batches_dates check (finished_on is null or finished_on >= started_on)
);

create unique index batches_one_active_per_incubator on public.batches (incubator_id) where status = 'active';
create index batches_incubator_idx on public.batches (incubator_id, started_on desc);
create index batches_organization_idx on public.batches (organization_id, started_on desc);

create trigger batches_set_updated_at
  before update on public.batches
  for each row execute function private.set_updated_at();

-- Tarefas do calendário marcadas como feitas
create table public.batch_checks (
  batch_id         uuid not null references public.batches (id) on delete cascade,
  organization_id  uuid not null references public.organizations (id) on delete cascade,
  day              integer not null check (day between 0 and 60),
  task_key         text not null check (task_key ~ '^[a-z0-9-]{1,40}$'),
  done_at          timestamptz not null default now(),
  done_by          uuid references auth.users (id) on delete set null default auth.uid(),
  primary key (batch_id, day, task_key)
);

alter table public.batches enable row level security;
alter table public.batch_checks enable row level security;

create policy "ninhadas: leitura por membros"
  on public.batches for select to authenticated
  using ((select private.is_org_member(organization_id)));

create policy "tarefas da ninhada: leitura por membros"
  on public.batch_checks for select to authenticated
  using ((select private.is_org_member(organization_id)));

revoke all on public.batches, public.batch_checks from anon;
revoke insert, update, delete on public.batches, public.batch_checks from authenticated;
grant select on public.batches, public.batch_checks to authenticated;

-- -----------------------------------------------------------------------------
-- Funções auxiliares
-- -----------------------------------------------------------------------------
create or replace function private.today_br()
returns date
language sql
stable
set search_path = ''
as $$
  select (now() at time zone 'America/Fortaleza')::date;
$$;

-- Ninhada que o usuário pode editar (proprietário ou operador); erro se não puder
create or replace function private.editable_batch(p_batch_id uuid)
returns public.batches
language plpgsql
security definer
set search_path = ''
as $$
declare
  v public.batches;
begin
  select * into v from public.batches where id = p_batch_id;
  if v.id is null
     or not private.has_org_role(v.organization_id, array['owner', 'operator']::public.org_role[]) then
    raise exception 'Ninhada não encontrada ou sem permissão' using errcode = '42501';
  end if;
  return v;
end;
$$;

create or replace function private.check_batch_input(p_species text, p_started_on date, p_egg_count integer)
returns void
language plpgsql
set search_path = ''
as $$
begin
  if p_species is null
     or p_species not in ('galinha', 'codorna', 'pato', 'pato-crioulo', 'angola', 'peru', 'ganso') then
    raise exception 'Espécie inválida' using errcode = '22023', hint = 'batch_species_invalid';
  end if;
  if p_started_on is null
     or p_started_on < private.today_br() - 60
     or p_started_on > private.today_br() + 30 then
    raise exception 'Data de início fora do permitido' using errcode = '22023', hint = 'batch_date_invalid';
  end if;
  if p_egg_count is null or p_egg_count not between 1 and 10000 then
    raise exception 'Quantidade de ovos inválida' using errcode = '22023', hint = 'batch_eggs_invalid';
  end if;
end;
$$;

revoke all on function private.today_br() from public, anon, authenticated;
revoke all on function private.editable_batch(uuid) from public, anon, authenticated;
revoke all on function private.check_batch_input(text, date, integer) from public, anon, authenticated;

-- -----------------------------------------------------------------------------
-- Iniciar ninhada
-- -----------------------------------------------------------------------------
create or replace function public.create_batch(
  p_incubator_id uuid,
  p_species text,
  p_started_on date,
  p_egg_count integer,
  p_label text default null
)
returns public.batches
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_org uuid;
  v public.batches;
begin
  select organization_id into v_org from public.incubators where id = p_incubator_id;
  if v_org is null
     or not private.has_org_role(v_org, array['owner', 'operator']::public.org_role[]) then
    raise exception 'Chocadeira não encontrada ou sem permissão' using errcode = '42501';
  end if;
  perform private.check_batch_input(p_species, p_started_on, p_egg_count);

  if exists (select 1 from public.batches where incubator_id = p_incubator_id and status = 'active') then
    raise exception 'Já existe uma ninhada em andamento nesta chocadeira'
      using errcode = '23505', hint = 'batch_active';
  end if;

  insert into public.batches (organization_id, incubator_id, species, label, started_on, egg_count)
  values (v_org, p_incubator_id, p_species, nullif(btrim(coalesce(p_label, '')), ''), p_started_on, p_egg_count)
  returning * into v;
  return v;
end;
$$;

-- -----------------------------------------------------------------------------
-- Corrigir dados de uma ninhada em andamento
-- -----------------------------------------------------------------------------
create or replace function public.update_batch(
  p_batch_id uuid,
  p_species text,
  p_started_on date,
  p_egg_count integer,
  p_label text default null
)
returns public.batches
language plpgsql
security definer
set search_path = ''
as $$
declare
  v public.batches := private.editable_batch(p_batch_id);
begin
  if v.status <> 'active' then
    raise exception 'Só dá para corrigir ninhadas em andamento' using errcode = '22023', hint = 'batch_closed';
  end if;
  perform private.check_batch_input(p_species, p_started_on, p_egg_count);

  update public.batches
    set species = p_species,
        started_on = p_started_on,
        egg_count = p_egg_count,
        label = nullif(btrim(coalesce(p_label, '')), '')
    where id = v.id
    returning * into v;
  return v;
end;
$$;

-- -----------------------------------------------------------------------------
-- Encerrar com o resultado (quantos nasceram)
-- -----------------------------------------------------------------------------
create or replace function public.finish_batch(
  p_batch_id uuid,
  p_hatched_count integer,
  p_infertile_count integer default null,
  p_notes text default null
)
returns public.batches
language plpgsql
security definer
set search_path = ''
as $$
declare
  v public.batches := private.editable_batch(p_batch_id);
begin
  if v.status = 'cancelled' then
    raise exception 'Ninhada cancelada' using errcode = '22023', hint = 'batch_closed';
  end if;
  if p_hatched_count is null or p_hatched_count < 0
     or coalesce(p_infertile_count, 0) < 0
     or p_hatched_count + coalesce(p_infertile_count, 0) > v.egg_count then
    raise exception 'Números do resultado inválidos' using errcode = '22023', hint = 'batch_counts_invalid';
  end if;
  if char_length(coalesce(p_notes, '')) > 1000 then
    raise exception 'Observação muito longa' using errcode = '22023', hint = 'batch_notes_invalid';
  end if;

  update public.batches
    set status = 'finished',
        hatched_count = p_hatched_count,
        infertile_count = p_infertile_count,
        notes = nullif(btrim(coalesce(p_notes, '')), ''),
        finished_on = greatest(started_on, coalesce(finished_on, private.today_br()))
    where id = v.id
    returning * into v;
  return v;
end;
$$;

-- -----------------------------------------------------------------------------
-- Cancelar (ninhada perdida, falta de energia...) ou reabrir uma encerrada
-- -----------------------------------------------------------------------------
create or replace function public.cancel_batch(p_batch_id uuid, p_notes text default null)
returns public.batches
language plpgsql
security definer
set search_path = ''
as $$
declare
  v public.batches := private.editable_batch(p_batch_id);
begin
  if v.status <> 'active' then
    raise exception 'Só dá para cancelar ninhadas em andamento' using errcode = '22023', hint = 'batch_closed';
  end if;
  update public.batches
    set status = 'cancelled',
        notes = coalesce(nullif(btrim(coalesce(p_notes, '')), ''), notes),
        finished_on = greatest(started_on, private.today_br())
    where id = v.id
    returning * into v;
  return v;
end;
$$;

create or replace function public.reopen_batch(p_batch_id uuid)
returns public.batches
language plpgsql
security definer
set search_path = ''
as $$
declare
  v public.batches := private.editable_batch(p_batch_id);
begin
  if v.status = 'active' then
    return v;
  end if;
  if exists (select 1 from public.batches where incubator_id = v.incubator_id and status = 'active') then
    raise exception 'Já existe outra ninhada em andamento nesta chocadeira'
      using errcode = '23505', hint = 'batch_active';
  end if;
  update public.batches
    set status = 'active', hatched_count = null, finished_on = null
    where id = v.id
    returning * into v;
  return v;
end;
$$;

create or replace function public.delete_batch(p_batch_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v public.batches := private.editable_batch(p_batch_id);
begin
  delete from public.batches where id = v.id;
end;
$$;

-- -----------------------------------------------------------------------------
-- Marcar ou desmarcar uma tarefa do calendário
-- -----------------------------------------------------------------------------
create or replace function public.set_batch_check(p_batch_id uuid, p_day integer, p_task_key text, p_done boolean)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v public.batches := private.editable_batch(p_batch_id);
begin
  if p_day is null or p_day not between 0 and 60 or p_task_key is null or p_task_key !~ '^[a-z0-9-]{1,40}$' then
    raise exception 'Tarefa inválida' using errcode = '22023', hint = 'task_invalid';
  end if;
  if p_done then
    insert into public.batch_checks (batch_id, organization_id, day, task_key)
    values (v.id, v.organization_id, p_day, p_task_key)
    on conflict (batch_id, day, task_key) do nothing;
  else
    delete from public.batch_checks where batch_id = v.id and day = p_day and task_key = p_task_key;
  end if;
  return p_done;
end;
$$;

revoke all on function public.create_batch(uuid, text, date, integer, text) from public, anon;
revoke all on function public.update_batch(uuid, text, date, integer, text) from public, anon;
revoke all on function public.finish_batch(uuid, integer, integer, text) from public, anon;
revoke all on function public.cancel_batch(uuid, text) from public, anon;
revoke all on function public.reopen_batch(uuid) from public, anon;
revoke all on function public.delete_batch(uuid) from public, anon;
revoke all on function public.set_batch_check(uuid, integer, text, boolean) from public, anon;
grant execute on function public.create_batch(uuid, text, date, integer, text) to authenticated;
grant execute on function public.update_batch(uuid, text, date, integer, text) to authenticated;
grant execute on function public.finish_batch(uuid, integer, integer, text) to authenticated;
grant execute on function public.cancel_batch(uuid, text) to authenticated;
grant execute on function public.reopen_batch(uuid) to authenticated;
grant execute on function public.delete_batch(uuid) to authenticated;
grant execute on function public.set_batch_check(uuid, integer, text, boolean) to authenticated;

-- -----------------------------------------------------------------------------
-- Visitante (link de compartilhamento): passa a ver a ninhada em andamento
-- (espécie, dia de início e quantidade de ovos) para acompanhar o ovo dia a dia.
-- -----------------------------------------------------------------------------
create or replace function public.shared_incubator(p_token text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_share public.incubator_shares;
  v_result jsonb;
begin
  v_share := private.valid_share(p_token);
  if v_share.id is null then
    return null;
  end if;

  -- Registra a visita no máximo uma vez por minuto (a página consulta a cada 5 s)
  if v_share.last_viewed_at is null or v_share.last_viewed_at < now() - interval '1 minute' then
    update public.incubator_shares
      set last_viewed_at = now(), view_count = view_count + 1
      where id = v_share.id;
  end if;

  select jsonb_build_object(
    'server_time', now(),
    'share', jsonb_build_object('label', v_share.label, 'expires_at', v_share.expires_at),
    'incubator', jsonb_build_object(
      'name', i.name,
      'model', i.model,
      'egg_capacity', i.egg_capacity
    ),
    'device', (
      select jsonb_build_object(
        'online', d.online,
        'last_seen_at', d.last_seen_at,
        'offline_since', d.offline_since,
        'last_measured_at', d.last_measured_at,
        'last_temperature_c', d.last_temperature_c,
        'last_humidity_pct', d.last_humidity_pct,
        'last_water_level_pct', d.last_water_level_pct,
        'last_rssi', d.last_rssi,
        'last_mains_power', d.last_mains_power
      )
      from public.devices d
      where d.incubator_id = i.id
    ),
    'settings', (
      select jsonb_build_object(
        'temp_min_c', a.temp_min_c,
        'temp_max_c', a.temp_max_c,
        'humidity_min_pct', a.humidity_min_pct,
        'humidity_max_pct', a.humidity_max_pct,
        'water_min_pct', a.water_min_pct,
        'offline_timeout_s', a.offline_timeout_s
      )
      from public.alarm_settings a
      where a.incubator_id = i.id
    ),
    'batch', (
      select jsonb_build_object(
        'species', b.species,
        'label', b.label,
        'started_on', b.started_on,
        'egg_count', b.egg_count
      )
      from public.batches b
      where b.incubator_id = i.id and b.status = 'active'
    ),
    'alarms', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', al.id,
        'type', al.type,
        'severity', al.severity,
        'message', al.message,
        'trigger_value', al.trigger_value,
        'threshold', al.threshold,
        'peak_value', al.peak_value,
        'started_at', al.started_at,
        'acknowledged_at', al.acknowledged_at
      ) order by al.started_at desc)
      from public.alarms al
      where al.incubator_id = i.id and al.resolved_at is null
    ), '[]'::jsonb)
  )
  into v_result
  from public.incubators i
  where i.id = v_share.incubator_id;

  return v_result;
end;
$$;

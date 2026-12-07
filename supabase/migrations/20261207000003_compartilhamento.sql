-- =============================================================================
-- Compartilhamento de chocadeira com visitantes (somente leitura, sem login)
--
-- O dono (ou operador) gera um link secreto /ver/<token>. Quem tem o link vê
-- leituras ao vivo, histórico, limites e alarmes ativos daquela chocadeira,
-- e nada mais: não vê o código do ESP32, a organização, outras chocadeiras
-- nem dados de pessoas, e não consegue alterar nada.
--
-- Os visitantes não acessam as tabelas: leem apenas pelas funções
-- public.shared_incubator() e public.shared_incubator_history(), que validam
-- o token e devolvem só os campos liberados.
-- =============================================================================

create table public.incubator_shares (
  id               uuid primary key default gen_random_uuid(),
  organization_id  uuid not null references public.organizations (id) on delete cascade,
  incubator_id     uuid not null references public.incubators (id) on delete cascade,
  -- 64 caracteres hexadecimais (duas UUID v4): impossível de adivinhar
  token            text not null unique
                   default replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '')
                   check (token ~ '^[0-9a-f]{64}$'),
  label            text check (label is null or char_length(btrim(label)) between 1 and 60),
  expires_at       timestamptz,
  revoked_at       timestamptz,
  last_viewed_at   timestamptz,
  view_count       integer not null default 0,
  created_by       uuid references auth.users (id) on delete set null default auth.uid(),
  created_at       timestamptz not null default now()
);

create index incubator_shares_incubator_idx on public.incubator_shares (incubator_id, created_at desc);

alter table public.incubator_shares enable row level security;

-- Membros da organização veem os links; criação e desativação só pelas funções abaixo
create policy "membros veem os links de compartilhamento"
  on public.incubator_shares for select to authenticated
  using ((select private.is_org_member(organization_id)));

revoke all on public.incubator_shares from anon;
revoke insert, update, delete on public.incubator_shares from authenticated;
grant select on public.incubator_shares to authenticated;

-- -----------------------------------------------------------------------------
-- Criar link (dono ou operador da chocadeira)
-- p_valid_hours nulo = sem prazo de validade
-- -----------------------------------------------------------------------------
create or replace function public.create_incubator_share(
  p_incubator_id uuid,
  p_label text default null,
  p_valid_hours integer default null
)
returns public.incubator_shares
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_org uuid;
  v_label text := nullif(btrim(coalesce(p_label, '')), '');
  v_row public.incubator_shares;
begin
  select organization_id into v_org from public.incubators where id = p_incubator_id;
  if v_org is null or not private.has_org_role(v_org, array['owner', 'operator']::public.org_role[]) then
    raise exception 'Sem permissão para compartilhar esta chocadeira' using errcode = '42501';
  end if;
  if p_valid_hours is not null and (p_valid_hours < 1 or p_valid_hours > 24 * 366) then
    raise exception 'Validade inválida' using errcode = '22023', hint = 'share_validity_invalid';
  end if;
  if (select count(*) from public.incubator_shares
      where incubator_id = p_incubator_id and revoked_at is null
        and (expires_at is null or expires_at > now())) >= 20 then
    raise exception 'Limite de links ativos atingido' using errcode = '54000', hint = 'share_limit';
  end if;

  insert into public.incubator_shares (organization_id, incubator_id, label, expires_at, created_by)
  values (
    v_org,
    p_incubator_id,
    left(v_label, 60),
    case when p_valid_hours is null then null else now() + make_interval(hours => p_valid_hours) end,
    auth.uid()
  )
  returning * into v_row;
  return v_row;
end;
$$;

-- -----------------------------------------------------------------------------
-- Desativar link (o visitante perde o acesso na hora)
-- -----------------------------------------------------------------------------
create or replace function public.revoke_incubator_share(p_share_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_org uuid;
begin
  select organization_id into v_org from public.incubator_shares where id = p_share_id;
  if v_org is null or not private.has_org_role(v_org, array['owner', 'operator']::public.org_role[]) then
    raise exception 'Sem permissão para desativar este link' using errcode = '42501';
  end if;
  update public.incubator_shares set revoked_at = coalesce(revoked_at, now()) where id = p_share_id;
end;
$$;

-- -----------------------------------------------------------------------------
-- Localiza um link válido pelo token (uso interno)
-- -----------------------------------------------------------------------------
create or replace function private.valid_share(p_token text)
returns public.incubator_shares
language sql
stable
security definer
set search_path = ''
as $$
  select s.*
  from public.incubator_shares s
  where p_token ~ '^[0-9a-f]{64}$'
    and s.token = p_token
    and s.revoked_at is null
    and (s.expires_at is null or s.expires_at > now())
  limit 1;
$$;
revoke all on function private.valid_share(text) from public, anon, authenticated;

-- -----------------------------------------------------------------------------
-- Visitante: estado atual da chocadeira (nulo se o link não vale)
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

-- -----------------------------------------------------------------------------
-- Visitante: histórico agregado para os gráficos (até 31 dias por consulta)
-- -----------------------------------------------------------------------------
create or replace function public.shared_incubator_history(
  p_token text,
  p_from timestamptz,
  p_to timestamptz,
  p_points integer default 240
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_share public.incubator_shares;
begin
  v_share := private.valid_share(p_token);
  if v_share.id is null then
    return null;
  end if;
  if p_to <= p_from or p_to - p_from > interval '31 days' then
    raise exception 'Intervalo inválido' using errcode = '22023', hint = 'range_invalid';
  end if;

  return jsonb_build_object(
    'series', coalesce((
      select jsonb_agg(to_jsonb(s) order by s.bucket)
      from public.telemetry_series(v_share.incubator_id, p_from, p_to, least(greatest(p_points, 10), 500)) s
    ), '[]'::jsonb),
    'alarms', coalesce((
      select jsonb_agg(jsonb_build_object('type', a.type, 'started_at', a.started_at, 'resolved_at', a.resolved_at))
      from public.alarms a
      where a.incubator_id = v_share.incubator_id
        and a.started_at < p_to
        and (a.resolved_at is null or a.resolved_at > p_from)
    ), '[]'::jsonb)
  );
end;
$$;

-- -----------------------------------------------------------------------------
-- Permissões
-- -----------------------------------------------------------------------------
revoke all on function public.create_incubator_share(uuid, text, integer) from public, anon;
revoke all on function public.revoke_incubator_share(uuid) from public, anon;
grant execute on function public.create_incubator_share(uuid, text, integer) to authenticated;
grant execute on function public.revoke_incubator_share(uuid) to authenticated;

revoke all on function public.shared_incubator(text) from public;
revoke all on function public.shared_incubator_history(text, timestamptz, timestamptz, integer) from public;
grant execute on function public.shared_incubator(text) to anon, authenticated;
grant execute on function public.shared_incubator_history(text, timestamptz, timestamptz, integer) to anon, authenticated;

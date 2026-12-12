-- Volley Keeper backend, migration 0001
-- Implements BACKEND_HANDOVER.md sections 3 and 4 on Supabase (Postgres + Auth + Realtime).
-- Run in the SQL editor or with `supabase db push`. Safe to run once on an empty project.
--
-- Design in one paragraph:
--   * Tables are readable through RLS policies. Event tables are written ONLY through the
--     push_* functions (no INSERT grant), which authorise, validate, deduplicate, assign the
--     server sequence number and return a per-event result.
--   * Event tables are append-only (trigger). Only the GDPR purge functions can lift that.
--   * Spectators have no account and no table access: they call spectator_* functions with a token.

begin;

-- ---------------------------------------------------------------------------
-- 1. Tables
-- ---------------------------------------------------------------------------

create table public.teams (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,
  created_at  timestamptz not null default now()
);

create table public.profiles (
  user_id      uuid primary key references auth.users(id) on delete cascade,
  role         text not null check (role in ('scorer','coach','admin')),
  team_id      uuid references public.teams(id) on delete set null,  -- default team of a coach
  display_name text,
  created_at   timestamptz not null default now()
);

-- Authoritative list of teams a coach may write for (a coach can have several).
create table public.coach_assignments (
  user_id  uuid not null references auth.users(id) on delete cascade,
  team_id  uuid not null references public.teams(id) on delete cascade,
  primary key (user_id, team_id)
);

create table public.tournaments (
  id         uuid primary key default gen_random_uuid(),
  owner      uuid not null references auth.users(id) on delete cascade,
  data       jsonb not null default '{}',
  updated_at timestamptz not null default now()
);

create table public.matches (
  id            uuid primary key default gen_random_uuid(),
  tournament_id uuid references public.tournaments(id) on delete set null,
  info          jsonb not null default '{}',   -- full match info, shared by the signed-in roles
  public_info   jsonb not null default '{}',   -- what spectators may see; the scorer publishes it
  scorer_id     uuid references auth.users(id) on delete set null,
  home_team_id  uuid references public.teams(id) on delete set null,
  away_team_id  uuid references public.teams(id) on delete set null,
  status        text not null default 'scheduled'
                check (status in ('scheduled','live','finished','cancelled')),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create index matches_scorer_idx on public.matches (scorer_id);
create index matches_home_idx   on public.matches (home_team_id);
create index matches_away_idx   on public.matches (away_team_id);

-- Spectator tokens live apart from matches so no other role can read them.
create table public.match_shares (
  token       text primary key default replace(gen_random_uuid()::text, '-', ''),
  match_id    uuid not null references public.matches(id) on delete cascade,
  created_by  uuid references auth.users(id) on delete set null,
  created_at  timestamptz not null default now(),
  expires_at  timestamptz,
  revoked_at  timestamptz
);
create index match_shares_match_idx on public.match_shares (match_id);

-- Per-match / per-team sequence counters (gapless because they roll back with the transaction).
create table public.match_counters (
  match_id uuid primary key references public.matches(id) on delete cascade,
  last_seq bigint not null default 0
);
create table public.coach_counters (
  team_id  uuid not null references public.teams(id) on delete cascade,
  match_id uuid not null references public.matches(id) on delete cascade,
  last_seq bigint not null default 0,
  primary key (team_id, match_id)
);

-- Open decision 4 lives here as data: change a flag, no code change needed.
create table public.event_types (
  type        text primary key,
  in_official boolean not null default false,  -- scorer may write it to the official stream
  in_coach    boolean not null default true,   -- coach may write it to the coach stream
  is_public   boolean not null default false   -- spectators see it (only meaningful if in_official)
);
insert into public.event_types (type, in_official, in_coach, is_public) values
  ('toss',          true,  true,  true),
  ('lineup',        true,  true,  true),
  ('startSet',      true,  true,  true),
  ('point',         true,  true,  true),
  ('removePoints',  true,  true,  true),
  ('signRoster',    true,  true,  false),
  ('signMatch',     true,  true,  false),
  ('timeout',       true,  true,  true),
  ('sub',           true,  true,  true),
  ('fivePlayers',   true,  true,  true),
  ('formation',     false, true,  false),
  ('note',          false, true,  false),
  ('remark',        true,  true,  true),
  ('sanction',      true,  true,  true),
  ('scout',         false, true,  false),
  ('planSub',       false, true,  false),
  ('dropPlan',      false, true,  false),
  ('endSet',        true,  true,  true),
  ('endSetEarly',   true,  true,  true),
  ('confirmEnd',    true,  true,  true),
  ('endMatch',      true,  true,  true);

create table public.official_events (
  match_id   uuid   not null references public.matches(id) on delete cascade,
  seq        bigint not null,                       -- server-assigned, per match
  event_id   text   not null check (char_length(event_id) between 1 and 100),
  type       text   not null references public.event_types(type),
  t          bigint not null,                       -- client time (epoch ms), informational
  payload    jsonb  not null default '{}',          -- the event without id, type and t
  author     uuid   references auth.users(id) on delete set null,  -- set by the server
  device     text,
  created_at timestamptz not null default clock_timestamp(),        -- server time wins
  primary key (match_id, seq),
  unique (match_id, event_id)
);

create table public.coach_events (
  match_id   uuid   not null references public.matches(id) on delete cascade,
  team_id    uuid   not null references public.teams(id) on delete cascade,
  seq        bigint not null,                       -- server-assigned, per (team, match)
  event_id   text   not null check (char_length(event_id) between 1 and 100),
  type       text   not null references public.event_types(type),
  t          bigint not null,
  payload    jsonb  not null default '{}',
  author     uuid   references auth.users(id) on delete set null,
  device     text,
  created_at timestamptz not null default clock_timestamp(),
  primary key (team_id, match_id, seq),
  unique (team_id, match_id, event_id)
);

create table public.audit_log (
  id       bigint generated always as identity primary key,
  at       timestamptz not null default clock_timestamp(),
  user_id  uuid,          -- no FK on purpose: the log must survive user deletion
  action   text not null,
  detail   jsonb not null default '{}'
);

-- ---------------------------------------------------------------------------
-- 2. Helper functions (used by RLS policies)
-- ---------------------------------------------------------------------------

create function public.my_role() returns text
language sql stable security definer set search_path = '' as $$
  select p.role from public.profiles p where p.user_id = auth.uid()
$$;

create function public.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select p.role = 'admin' from public.profiles p where p.user_id = auth.uid()), false)
$$;

create function public.my_teams() returns setof uuid
language sql stable security definer set search_path = '' as $$
  select a.team_id from public.coach_assignments a where a.user_id = auth.uid()
$$;

-- Can the caller read the official stream of this match?
create function public.can_read_match(p_match uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.matches m
    where m.id = p_match
      and (
        public.is_admin()
        or (m.scorer_id = auth.uid() and public.my_role() = 'scorer')
        or (public.my_role() = 'coach'
            and (m.home_team_id in (select public.my_teams())
              or m.away_team_id in (select public.my_teams())))
      )
  )
$$;

-- ---------------------------------------------------------------------------
-- 3. Audit helper and triggers
-- ---------------------------------------------------------------------------

create function public.audit(p_action text, p_detail jsonb default '{}') returns void
language plpgsql security definer set search_path = '' as $$
begin
  -- During a GDPR purge no row may re-introduce the deleted person's id.
  if coalesce(current_setting('app.purge', true), '') = 'on' then return; end if;
  insert into public.audit_log (user_id, action, detail) values (auth.uid(), p_action, p_detail);
end $$;

create function public.trg_audit_profiles() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    perform public.audit('profile_create', jsonb_build_object('user', new.user_id, 'role', new.role, 'team', new.team_id));
  elsif tg_op = 'UPDATE' then
    if new.role is distinct from old.role or new.team_id is distinct from old.team_id then
      perform public.audit('role_change', jsonb_build_object('user', new.user_id,
        'role_from', old.role, 'role_to', new.role, 'team_from', old.team_id, 'team_to', new.team_id));
    end if;
  else
    perform public.audit('profile_delete', jsonb_build_object('user', old.user_id, 'role', old.role));
    return old;
  end if;
  return new;
end $$;
create trigger audit_profiles after insert or update or delete on public.profiles
  for each row execute function public.trg_audit_profiles();

create function public.trg_audit_assignments() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    perform public.audit('coach_assign', jsonb_build_object('user', new.user_id, 'team', new.team_id));
    return new;
  end if;
  perform public.audit('coach_unassign', jsonb_build_object('user', old.user_id, 'team', old.team_id));
  return old;
end $$;
create trigger audit_assignments after insert or delete on public.coach_assignments
  for each row execute function public.trg_audit_assignments();

create function public.trg_audit_matches() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform public.audit('assign_scorer', jsonb_build_object('match', new.id, 'from', old.scorer_id, 'to', new.scorer_id));
  return new;
end $$;
create trigger audit_matches after update of scorer_id on public.matches
  for each row when (old.scorer_id is distinct from new.scorer_id)
  execute function public.trg_audit_matches();

-- Only a short whitelist of client-reported actions; everything else is logged by the server itself.
create function public.log_client_event(p_action text, p_detail jsonb default '{}') returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'not authenticated' using errcode = '28000'; end if;
  if p_action not in ('sign_in','sign_out','export','restore') then
    raise exception 'action not allowed: %', p_action using errcode = '22023';
  end if;
  perform public.audit(p_action, coalesce(p_detail, '{}'::jsonb));
end $$;

-- ---------------------------------------------------------------------------
-- 4. Append-only guard (defence in depth; also protects against the service role)
-- ---------------------------------------------------------------------------

create function public.forbid_mutation() returns trigger
language plpgsql as $$
begin
  if coalesce(current_setting('app.purge', true), '') = 'on' then
    if tg_op = 'DELETE' then return old; else return new; end if;
  end if;
  raise exception 'append-only table: % is not allowed on %', tg_op, tg_table_name using errcode = '42501';
end $$;

create trigger official_events_append_only before update or delete on public.official_events
  for each row execute function public.forbid_mutation();
create trigger coach_events_append_only before update or delete on public.coach_events
  for each row execute function public.forbid_mutation();
create trigger audit_log_append_only before update or delete on public.audit_log
  for each row execute function public.forbid_mutation();
create trigger official_events_no_truncate before truncate on public.official_events
  for each statement execute function public.forbid_mutation();
create trigger coach_events_no_truncate before truncate on public.coach_events
  for each statement execute function public.forbid_mutation();
create trigger audit_log_no_truncate before truncate on public.audit_log
  for each statement execute function public.forbid_mutation();

-- ---------------------------------------------------------------------------
-- 5. Schedule data rules: latest updated_at wins, started matches are never overwritten
-- ---------------------------------------------------------------------------

create function public.trg_matches_guard() returns trigger
language plpgsql as $$
begin
  -- a client clock in the future must not freeze the row
  if new.updated_at > clock_timestamp() then
    new.updated_at := clock_timestamp();
  end if;
  if new.updated_at < old.updated_at then
    -- stale schedule data: skipped silently, the newer row stays
    if new.info is distinct from old.info or new.tournament_id is distinct from old.tournament_id then
      return null;
    end if;
    new.updated_at := clock_timestamp();
  end if;
  if new.updated_at is not distinct from old.updated_at then
    new.updated_at := clock_timestamp();
  end if;
  if old.status <> 'scheduled' and new.info is distinct from old.info and not public.is_admin() then
    new.info := old.info;  -- started matches keep their info
  end if;
  return new;
end $$;
create trigger matches_guard before update on public.matches
  for each row execute function public.trg_matches_guard();

create function public.trg_tournaments_guard() returns trigger
language plpgsql as $$
begin
  if new.updated_at > clock_timestamp() then new.updated_at := clock_timestamp(); end if;
  if new.updated_at < old.updated_at then return null; end if;
  if new.updated_at is not distinct from old.updated_at then
    new.updated_at := clock_timestamp();
  end if;
  return new;
end $$;
create trigger tournaments_guard before update on public.tournaments
  for each row execute function public.trg_tournaments_guard();

-- Only coaches can hold team assignments.
create function public.trg_assignment_role() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.profiles p where p.user_id = new.user_id and p.role = 'coach') then
    raise exception 'user is not a coach' using errcode = '23514';
  end if;
  return new;
end $$;
create trigger assignment_role before insert or update on public.coach_assignments
  for each row execute function public.trg_assignment_role();

-- ---------------------------------------------------------------------------
-- 6. Row-Level Security
-- ---------------------------------------------------------------------------

alter table public.teams             enable row level security;
alter table public.profiles          enable row level security;
alter table public.coach_assignments enable row level security;
alter table public.tournaments       enable row level security;
alter table public.matches           enable row level security;
alter table public.match_shares      enable row level security;
alter table public.match_counters    enable row level security;
alter table public.coach_counters    enable row level security;
alter table public.event_types       enable row level security;
alter table public.official_events   enable row level security;
alter table public.coach_events      enable row level security;
alter table public.audit_log         enable row level security;

-- profiles: read your own, admin manages all
create policy profiles_select on public.profiles for select to authenticated
  using (user_id = (select auth.uid()) or (select public.is_admin()));
create policy profiles_admin_write on public.profiles for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

-- teams: admin manages; a coach reads the teams they are assigned to
create policy teams_select on public.teams for select to authenticated
  using ((select public.is_admin()) or id in (select public.my_teams()));
create policy teams_admin_write on public.teams for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

create policy assignments_select on public.coach_assignments for select to authenticated
  using (user_id = (select auth.uid()) or (select public.is_admin()));
create policy assignments_admin_write on public.coach_assignments for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

-- event_types: everyone signed in reads the config, admin edits it
create policy event_types_select on public.event_types for select to authenticated using (true);
create policy event_types_admin_write on public.event_types for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

-- matches
create policy matches_select on public.matches for select to authenticated
  using (
    (select public.is_admin())
    or (scorer_id = (select auth.uid()) and (select public.my_role()) = 'scorer')
    or ((select public.my_role()) = 'coach'
        and (home_team_id in (select public.my_teams()) or away_team_id in (select public.my_teams())))
  );
create policy matches_insert on public.matches for insert to authenticated
  with check (
    (select public.is_admin())
    or (scorer_id = (select auth.uid()) and (select public.my_role()) = 'scorer')
  );
create policy matches_update on public.matches for update to authenticated
  using (
    (select public.is_admin())
    or (scorer_id = (select auth.uid()) and (select public.my_role()) = 'scorer')
  )
  with check (
    (select public.is_admin())
    or (scorer_id = (select auth.uid()) and (select public.my_role()) = 'scorer')
  );

-- tournaments: owner and admin write; read what you own or what belongs to a match you can read
create policy tournaments_select on public.tournaments for select to authenticated
  using (
    owner = (select auth.uid())
    or (select public.is_admin())
    or exists (select 1 from public.matches m where m.tournament_id = tournaments.id)  -- matches RLS applies
  );
create policy tournaments_insert on public.tournaments for insert to authenticated
  with check (owner = (select auth.uid()) and (select public.my_role()) in ('scorer','admin'));
create policy tournaments_update on public.tournaments for update to authenticated
  using (owner = (select auth.uid()) or (select public.is_admin()))
  with check (owner = (select auth.uid()) or (select public.is_admin()));

-- share tokens: only the scorer of the match and admin
create policy shares_select on public.match_shares for select to authenticated
  using (
    (select public.is_admin())
    or exists (select 1 from public.matches m
               where m.id = match_shares.match_id and m.scorer_id = (select auth.uid()))
  );

-- official stream: read only. Writes go through push_official_events().
create policy official_select on public.official_events for select to authenticated
  using ((select public.can_read_match(match_id)));

-- coach stream: read only for assigned coaches (any of their teams) and admin
create policy coach_select on public.coach_events for select to authenticated
  using ((select public.is_admin()) or team_id in (select public.my_teams()));

create policy audit_select on public.audit_log for select to authenticated
  using ((select public.is_admin()));

-- ---------------------------------------------------------------------------
-- 7. Grants (Supabase grants everything by default; take it all back, then give what is needed)
-- ---------------------------------------------------------------------------

revoke all on all tables    in schema public from anon, authenticated;
revoke all on all functions in schema public from PUBLIC, anon, authenticated;
alter default privileges in schema public revoke all on tables    from anon, authenticated;
alter default privileges in schema public revoke all on functions from PUBLIC, anon, authenticated;

grant select on public.teams, public.profiles, public.coach_assignments, public.event_types,
                public.tournaments, public.matches, public.match_shares,
                public.official_events, public.coach_events, public.audit_log
  to authenticated;

-- admin-only tables are written directly (policies restrict to admin)
grant insert, update, delete on public.teams, public.profiles, public.coach_assignments, public.event_types
  to authenticated;

grant insert, update on public.tournaments to authenticated;
grant insert (id, tournament_id, info, public_info, scorer_id, home_team_id, away_team_id, status, updated_at)
  on public.matches to authenticated;
-- scorer_id is deliberately absent: reassignment only through assign_scorer()
grant update (tournament_id, info, public_info, home_team_id, away_team_id, status, updated_at)
  on public.matches to authenticated;

grant execute on function public.my_role(), public.is_admin(), public.my_teams(),
                          public.can_read_match(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- 8. Writing events: push_official_events and push_coach_events
--    Input element shape (as the app stores it):  { "id": "...", "type": "point", "t": 1733900000000, ...payload }
--    Output per element: ev_id, outcome ('accepted' | 'duplicate' | 'rejected'), ev_seq, reason
--    A whole-call problem (not signed in, not your match, batch too large) raises an error instead.
-- ---------------------------------------------------------------------------

create function public.push_official_events(p_match uuid, p_device text, p_events jsonb)
returns table (ev_id text, outcome text, ev_seq bigint, reason text)
language plpgsql security definer set search_path = '' as $$
declare
  v_uid   uuid := auth.uid();
  v_match public.matches%rowtype;
  v_e     jsonb;
  v_t     bigint;
  v_type  text;
  v_seq   bigint;
begin
  if v_uid is null then raise exception 'not authenticated' using errcode = '28000'; end if;
  if p_events is null or jsonb_typeof(p_events) <> 'array' then
    raise exception 'p_events must be a JSON array' using errcode = '22023';
  end if;
  if jsonb_array_length(p_events) > 500 then
    raise exception 'batch too large (max 500 events)' using errcode = '54000';
  end if;

  select * into v_match from public.matches m where m.id = p_match;
  if not found or v_match.scorer_id is distinct from v_uid or public.my_role() <> 'scorer' then
    raise exception 'you are not the scorer of this match' using errcode = '42501';
  end if;
  if v_match.status = 'cancelled' then
    raise exception 'match is cancelled' using errcode = '42501';
  end if;

  for v_e in select e.value from jsonb_array_elements(p_events) as e(value) loop
    ev_id := null; ev_seq := null; reason := null; outcome := null;

    if jsonb_typeof(v_e) <> 'object' then
      outcome := 'rejected'; reason := 'not_an_object'; return next; continue;
    end if;
    ev_id  := v_e->>'id';
    v_type := v_e->>'type';
    begin v_t := (v_e->>'t')::bigint; exception when others then v_t := null; end;

    if ev_id is null or char_length(ev_id) not between 1 and 100 then
      outcome := 'rejected'; reason := 'bad_event_id'; return next; continue;
    end if;
    if v_t is null or v_t < 0 then
      outcome := 'rejected'; reason := 'bad_time'; return next; continue;
    end if;
    if not exists (select 1 from public.event_types et where et.type = v_type and et.in_official) then
      outcome := 'rejected'; reason := 'type_not_allowed'; return next; continue;
    end if;
    if octet_length(v_e::text) > 65536 then
      outcome := 'rejected'; reason := 'too_large'; return next; continue;
    end if;

    select o.seq into v_seq from public.official_events o where o.match_id = p_match and o.event_id = ev_id;
    if found then
      outcome := 'duplicate'; ev_seq := v_seq; return next; continue;
    end if;

    begin
      insert into public.match_counters as c (match_id, last_seq) values (p_match, 1)
        on conflict (match_id) do update set last_seq = c.last_seq + 1
        returning c.last_seq into v_seq;
      insert into public.official_events (match_id, seq, event_id, type, t, payload, author, device)
        values (p_match, v_seq, ev_id, v_type, v_t, v_e - 'id' - 'type' - 't', v_uid, left(p_device, 100));
      outcome := 'accepted'; ev_seq := v_seq;
    exception when unique_violation then
      -- raced with another device of the same scorer; the sub-transaction rolled the counter back too
      select o.seq into v_seq from public.official_events o where o.match_id = p_match and o.event_id = ev_id;
      outcome := 'duplicate'; ev_seq := v_seq;
    end;
    return next;

    if outcome = 'accepted' then
      if v_type = 'startSet' then
        update public.matches set status = 'live', updated_at = clock_timestamp()
          where id = p_match and status = 'scheduled';
      elsif v_type = 'endMatch' then
        update public.matches set status = 'finished', updated_at = clock_timestamp()
          where id = p_match and status <> 'finished';
      end if;
    end if;
  end loop;
end $$;

create function public.push_coach_events(p_match uuid, p_team uuid, p_device text, p_events jsonb)
returns table (ev_id text, outcome text, ev_seq bigint, reason text)
language plpgsql security definer set search_path = '' as $$
declare
  v_uid   uuid := auth.uid();
  v_match public.matches%rowtype;
  v_e     jsonb;
  v_t     bigint;
  v_type  text;
  v_seq   bigint;
begin
  if v_uid is null then raise exception 'not authenticated' using errcode = '28000'; end if;
  if p_events is null or jsonb_typeof(p_events) <> 'array' then
    raise exception 'p_events must be a JSON array' using errcode = '22023';
  end if;
  if jsonb_array_length(p_events) > 500 then
    raise exception 'batch too large (max 500 events)' using errcode = '54000';
  end if;
  if public.my_role() <> 'coach'
     or not exists (select 1 from public.coach_assignments a where a.user_id = v_uid and a.team_id = p_team) then
    raise exception 'you are not a coach of this team' using errcode = '42501';
  end if;
  select * into v_match from public.matches m where m.id = p_match;
  if not found or (v_match.home_team_id is distinct from p_team and v_match.away_team_id is distinct from p_team) then
    raise exception 'this team is not part of the match' using errcode = '42501';
  end if;

  for v_e in select e.value from jsonb_array_elements(p_events) as e(value) loop
    ev_id := null; ev_seq := null; reason := null; outcome := null;

    if jsonb_typeof(v_e) <> 'object' then
      outcome := 'rejected'; reason := 'not_an_object'; return next; continue;
    end if;
    ev_id  := v_e->>'id';
    v_type := v_e->>'type';
    begin v_t := (v_e->>'t')::bigint; exception when others then v_t := null; end;

    if ev_id is null or char_length(ev_id) not between 1 and 100 then
      outcome := 'rejected'; reason := 'bad_event_id'; return next; continue;
    end if;
    if v_t is null or v_t < 0 then
      outcome := 'rejected'; reason := 'bad_time'; return next; continue;
    end if;
    if not exists (select 1 from public.event_types et where et.type = v_type and et.in_coach) then
      outcome := 'rejected'; reason := 'type_not_allowed'; return next; continue;
    end if;
    if octet_length(v_e::text) > 65536 then
      outcome := 'rejected'; reason := 'too_large'; return next; continue;
    end if;

    select o.seq into v_seq from public.coach_events o
      where o.team_id = p_team and o.match_id = p_match and o.event_id = ev_id;
    if found then
      outcome := 'duplicate'; ev_seq := v_seq; return next; continue;
    end if;

    begin
      insert into public.coach_counters as c (team_id, match_id, last_seq) values (p_team, p_match, 1)
        on conflict (team_id, match_id) do update set last_seq = c.last_seq + 1
        returning c.last_seq into v_seq;
      insert into public.coach_events (match_id, team_id, seq, event_id, type, t, payload, author, device)
        values (p_match, p_team, v_seq, ev_id, v_type, v_t, v_e - 'id' - 'type' - 't', v_uid, left(p_device, 100));
      outcome := 'accepted'; ev_seq := v_seq;
    exception when unique_violation then
      select o.seq into v_seq from public.coach_events o
        where o.team_id = p_team and o.match_id = p_match and o.event_id = ev_id;
      outcome := 'duplicate'; ev_seq := v_seq;
    end;
    return next;
  end loop;
end $$;

grant execute on function public.push_official_events(uuid, text, jsonb),
                          public.push_coach_events(uuid, uuid, text, jsonb),
                          public.log_client_event(text, jsonb) to authenticated;

-- ---------------------------------------------------------------------------
-- 9. Scorer takeover and share tokens
-- ---------------------------------------------------------------------------

create function public.assign_scorer(p_match uuid, p_scorer uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'admin only' using errcode = '42501'; end if;
  if p_scorer is not null and not exists
     (select 1 from public.profiles p where p.user_id = p_scorer and p.role = 'scorer') then
    raise exception 'target user is not a scorer' using errcode = '23514';
  end if;
  update public.matches set scorer_id = p_scorer, updated_at = clock_timestamp() where id = p_match;
  if not found then raise exception 'match not found' using errcode = 'P0002'; end if;
end $$;

create function public.create_share(p_match uuid, p_expires timestamptz default null) returns text
language plpgsql security definer set search_path = '' as $$
declare v_token text;
begin
  if not (public.is_admin() or exists
      (select 1 from public.matches m where m.id = p_match and m.scorer_id = auth.uid())) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  insert into public.match_shares (match_id, created_by, expires_at)
    values (p_match, auth.uid(), p_expires) returning token into v_token;
  perform public.audit('share_create', jsonb_build_object('match', p_match));
  return v_token;
end $$;

create function public.revoke_share(p_token text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_match uuid;
begin
  select s.match_id into v_match from public.match_shares s where s.token = p_token;
  if v_match is null or not (public.is_admin() or exists
      (select 1 from public.matches m where m.id = v_match and m.scorer_id = auth.uid())) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  update public.match_shares set revoked_at = now() where token = p_token and revoked_at is null;
  perform public.audit('share_revoke', jsonb_build_object('match', v_match));
end $$;

grant execute on function public.assign_scorer(uuid, uuid),
                          public.create_share(uuid, timestamptz),
                          public.revoke_share(text) to authenticated;

-- ---------------------------------------------------------------------------
-- 10. Spectators: token in, filtered data out. No table access, no account.
-- ---------------------------------------------------------------------------

create function public.spectator_match(p_token text)
returns table (match_id uuid, status text, public_info jsonb)
language sql stable security definer set search_path = '' as $$
  select m.id, m.status, m.public_info
  from public.match_shares s
  join public.matches m on m.id = s.match_id
  where s.token = p_token and s.revoked_at is null and (s.expires_at is null or s.expires_at > now())
$$;

create function public.spectator_events(p_token text, p_after bigint default 0, p_limit int default 500)
returns table (seq bigint, event_id text, type text, t bigint, payload jsonb, created_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select e.seq, e.event_id, e.type, e.t, e.payload, e.created_at
  from public.match_shares s
  join public.official_events e on e.match_id = s.match_id
  join public.event_types et on et.type = e.type
  where s.token = p_token and s.revoked_at is null and (s.expires_at is null or s.expires_at > now())
    and et.is_public and et.in_official
    and e.seq > coalesce(p_after, 0)
  order by e.seq
  limit least(greatest(coalesce(p_limit, 500), 1), 1000)
$$;

grant execute on function public.spectator_match(text),
                          public.spectator_events(text, bigint, int) to anon, authenticated;

-- Live push to spectators: a Realtime broadcast on a topic only holders of the token know.
-- Failure here must never block scoring, hence the exception handler.
create function public.trg_broadcast_public_event() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_token text;
begin
  if not coalesce((select et.is_public from public.event_types et where et.type = new.type), false) then
    return null;
  end if;
  for v_token in
    select s.token from public.match_shares s
    where s.match_id = new.match_id and s.revoked_at is null and (s.expires_at is null or s.expires_at > now())
  loop
    begin
      perform realtime.send(
        jsonb_build_object('seq', new.seq, 'event_id', new.event_id, 'type', new.type,
                           't', new.t, 'payload', new.payload, 'created_at', new.created_at),
        'event', 'spectator:' || v_token, false);
    exception when others then
      null;
    end;
  end loop;
  return null;
end $$;
create trigger official_events_broadcast after insert on public.official_events
  for each row execute function public.trg_broadcast_public_event();

-- ---------------------------------------------------------------------------
-- 11. GDPR: delete a user, delete a team (the only paths allowed to lift append-only)
-- ---------------------------------------------------------------------------

create function public.admin_delete_user(p_user uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'admin only' using errcode = '42501'; end if;
  perform set_config('app.purge', 'on', true);
  delete from public.coach_events where author = p_user;
  update public.official_events set author = null where author = p_user;
  update public.audit_log set user_id = null where user_id = p_user;
  update public.audit_log set detail = detail - 'user' - 'from' - 'to' where detail ->> 'user' = p_user::text
                                                                          or detail ->> 'from' = p_user::text
                                                                          or detail ->> 'to'   = p_user::text;
  delete from auth.users where id = p_user;
  perform set_config('app.purge', 'off', true);
  perform public.audit('user_delete', jsonb_build_object('target_hash', md5(p_user::text)));
end $$;

create function public.admin_delete_team(p_team uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'admin only' using errcode = '42501'; end if;
  perform set_config('app.purge', 'on', true);
  delete from public.coach_events where team_id = p_team;
  delete from public.teams where id = p_team;   -- cascades assignments, counters; matches keep a null team
  perform set_config('app.purge', 'off', true);
  perform public.audit('team_delete', jsonb_build_object('target_hash', md5(p_team::text)));
end $$;

grant execute on function public.admin_delete_user(uuid), public.admin_delete_team(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- 12. Realtime (signed-in roles subscribe to table changes; RLS filters what they receive)
-- ---------------------------------------------------------------------------

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.official_events, public.coach_events, public.matches;
  end if;
end $$;

commit;

-- ---------------------------------------------------------------------------
-- 13. Seed the first admin (run AFTER that person has signed in once, so the auth user exists).
--     Replace the email, then run this block by hand.
-- ---------------------------------------------------------------------------
-- insert into public.profiles (user_id, role, display_name)
--   select id, 'admin', 'Owner' from auth.users where email = 'owner@example.com';

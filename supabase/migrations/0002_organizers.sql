-- Volley Keeper backend, migration 0002: organizers, ownership, per-match and per-team assignment
-- Replaces the global per-user role (scorer / coach / admin) of 0001 with:
--   * platform level:  'admin' (you) and organizers (appointed, GDPR terms accepted, optional club)
--   * ownership:       an organizer owns the tournaments, matches and teams they publish
--   * assignment:      a scorer is whoever is matches.scorer_id; a coach is whoever is in coach_assignments for a team
-- Anyone can still use the app locally with no account; only organizers publish online.
-- Run after 0001. Existing profiles are kept; 'scorer' and 'coach' profile roles become plain users.

begin;

-- ---------------------------------------------------------------------------
-- 1. Profiles: platform role only; every account gets a profile automatically
-- ---------------------------------------------------------------------------
update public.profiles set role = 'user' where role in ('scorer','coach');
alter table public.profiles drop constraint profiles_role_check;
alter table public.profiles add constraint profiles_role_check check (role in ('user','admin'));
alter table public.profiles alter column role set default 'user';

create function public.trg_new_user_profile() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (user_id, role) values (new.id, 'user') on conflict do nothing;
  return new;
end $$;
create trigger new_user_profile after insert on auth.users
  for each row execute function public.trg_new_user_profile();
insert into public.profiles (user_id, role) select id, 'user' from auth.users on conflict do nothing;

-- ---------------------------------------------------------------------------
-- 2. Organizers: appointed by an admin or another organizer, active once the terms are accepted
-- ---------------------------------------------------------------------------
create table public.terms_versions (
  version      text primary key,
  published_at timestamptz not null default now()
);
insert into public.terms_versions (version) values ('2026-12-draft');

create table public.organizers (
  user_id                    uuid primary key references auth.users(id) on delete cascade,
  appointed_by               uuid references auth.users(id) on delete set null,
  appointed_at               timestamptz not null default now(),
  plan                       text not null default 'test',            -- billing later; no paid plans yet
  terms_version              text references public.terms_versions(version),
  gdpr_accepted_at           timestamptz,                             -- null = appointed, not yet active
  club_name                  text check (club_name is null or char_length(club_name) between 1 and 200),
  club_authority_confirmed_at timestamptz,
  revoked_at                 timestamptz,
  -- a club may only be named together with the confirmation of authority
  constraint organizers_club_authority check (club_name is null or club_authority_confirmed_at is not null)
);

-- ---------------------------------------------------------------------------
-- 3. Ownership
-- ---------------------------------------------------------------------------
alter table public.matches add column owner uuid references auth.users(id) on delete set null;
update public.matches set owner = scorer_id where owner is null;
alter table public.teams   add column owner uuid references auth.users(id) on delete set null;
alter table public.teams   add column tournament_id uuid references public.tournaments(id) on delete set null;
-- Personal or club: null = personal, otherwise the name of the club or association it is published under.
-- Fixed when published (not in any update grant), so personal and club items are never mixed up.
alter table public.tournaments add column club text check (club is null or char_length(club) between 1 and 200);
alter table public.matches     add column club text check (club is null or char_length(club) between 1 and 200);
alter table public.teams       add column club text check (club is null or char_length(club) between 1 and 200);
create index matches_owner_idx on public.matches (owner);
create index teams_owner_idx   on public.teams (owner);

-- Co-organizers of one tournament (each must be an active organizer).
create table public.tournament_organizers (
  tournament_id uuid not null references public.tournaments(id) on delete cascade,
  user_id       uuid not null references auth.users(id) on delete cascade,
  added_by      uuid references auth.users(id) on delete set null,
  primary key (tournament_id, user_id)
);

-- ---------------------------------------------------------------------------
-- 4. Helpers
-- ---------------------------------------------------------------------------
create or replace function public.is_organizer() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.organizers o
    where o.user_id = auth.uid() and o.revoked_at is null and o.gdpr_accepted_at is not null
  )
$$;

-- Platform status for routing in the app: admin, organizer (active), or member.
create or replace function public.my_role() returns text
language sql stable security definer set search_path = '' as $$
  select case when public.is_admin() then 'admin' when public.is_organizer() then 'organizer' else 'member' end
$$;

create function public.manages_tournament(p_tournament uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.is_admin() or exists (
    select 1 from public.tournaments t
    where t.id = p_tournament
      and (t.owner = auth.uid()
           or exists (select 1 from public.tournament_organizers x where x.tournament_id = t.id and x.user_id = auth.uid()))
  ) and public.is_organizer()
$$;

create function public.manages_match(p_match uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.is_admin() or exists (
    select 1 from public.matches m
    where m.id = p_match
      and ((m.owner = auth.uid() and public.is_organizer())
           or (m.tournament_id is not null and public.manages_tournament(m.tournament_id)))
  )
$$;

create function public.manages_team(p_team uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.is_admin() or exists (
    select 1 from public.teams t
    where t.id = p_team
      and ((t.owner = auth.uid() and public.is_organizer())
           or (t.tournament_id is not null and public.manages_tournament(t.tournament_id)))
  )
$$;

create or replace function public.can_read_match(p_match uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.manages_match(p_match) or exists (
    select 1 from public.matches m
    where m.id = p_match
      and (m.scorer_id = auth.uid()
           or m.home_team_id in (select public.my_teams())
           or m.away_team_id in (select public.my_teams()))
  )
$$;

-- ---------------------------------------------------------------------------
-- 5. Organizer lifecycle (functions only; the table has no write grant)
-- ---------------------------------------------------------------------------
create function public.appoint_organizer(p_email text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_user uuid;
begin
  if not (public.is_admin() or public.is_organizer()) then raise exception 'only an admin or an organizer can appoint organizers' using errcode = '42501'; end if;
  select u.id into v_user from auth.users u where lower(u.email) = lower(trim(p_email));
  if v_user is null then raise exception 'no account with that email: they must sign up first' using errcode = 'P0002'; end if;
  if exists (select 1 from public.organizers o where o.user_id = v_user and o.revoked_at is null) then
    raise exception 'already an organizer' using errcode = '23505';
  end if;
  insert into public.organizers as o (user_id, appointed_by) values (v_user, auth.uid())
    on conflict (user_id) do update
      set appointed_by = auth.uid(), appointed_at = now(), revoked_at = null,
          gdpr_accepted_at = null, terms_version = null, club_name = null, club_authority_confirmed_at = null;
  perform public.audit('organizer_appoint', jsonb_build_object('user', v_user));
end $$;

-- The appointee accepts the current terms (GDPR) and may name a club or association and confirm their authority for it.
create function public.accept_organizer_terms(p_version text, p_club text default null, p_authority boolean default false) returns void
language plpgsql security definer set search_path = '' as $$
declare v_club text := nullif(trim(coalesce(p_club, '')), '');
begin
  if auth.uid() is null then raise exception 'not authenticated' using errcode = '28000'; end if;
  if p_version is distinct from (select t.version from public.terms_versions t order by t.published_at desc, t.version desc limit 1) then
    raise exception 'these are not the current terms' using errcode = '22023';
  end if;
  if v_club is not null and p_authority is not true then
    raise exception 'to register a club or association you must confirm that you are authorised to manage tournaments on its behalf' using errcode = '22023';
  end if;
  update public.organizers set
      terms_version = p_version, gdpr_accepted_at = now(), club_name = v_club,
      club_authority_confirmed_at = case when v_club is null then null else now() end
    where user_id = auth.uid() and revoked_at is null;
  if not found then raise exception 'you have not been appointed as an organizer' using errcode = '42501'; end if;
  perform public.audit('organizer_accept', jsonb_build_object('version', p_version, 'club', v_club, 'authority', v_club is not null));
end $$;

-- Change or remove the club later; naming one needs the confirmation again.
create function public.set_organizer_club(p_club text, p_authority boolean default false) returns void
language plpgsql security definer set search_path = '' as $$
declare v_club text := nullif(trim(coalesce(p_club, '')), '');
begin
  if not public.is_organizer() then raise exception 'organizers only' using errcode = '42501'; end if;
  if v_club is not null and p_authority is not true then
    raise exception 'confirm that you are authorised to manage tournaments on behalf of this club or association' using errcode = '22023';
  end if;
  update public.organizers set club_name = v_club,
      club_authority_confirmed_at = case when v_club is null then null else now() end
    where user_id = auth.uid();
  perform public.audit('organizer_club', jsonb_build_object('club', v_club));
end $$;

create function public.revoke_organizer(p_user uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not (public.is_admin() or exists (select 1 from public.organizers o where o.user_id = p_user and o.appointed_by = auth.uid())) then
    raise exception 'only an admin or the organizer who appointed them can revoke' using errcode = '42501';
  end if;
  update public.organizers set revoked_at = now() where user_id = p_user and revoked_at is null;
  if not found then raise exception 'not an active organizer' using errcode = 'P0002'; end if;
  perform public.audit('organizer_revoke', jsonb_build_object('user', p_user));
end $$;

-- ---------------------------------------------------------------------------
-- 6. Assignment (by email, so people are invited by the address they signed up with)
-- ---------------------------------------------------------------------------
create function public.user_by_email(p_email text) returns uuid
language plpgsql stable security definer set search_path = '' as $$
declare v_user uuid;
begin
  select u.id into v_user from auth.users u where lower(u.email) = lower(trim(p_email));
  if v_user is null then raise exception 'no account with that email: they must sign up first' using errcode = 'P0002'; end if;
  return v_user;
end $$;

create or replace function public.assign_scorer(p_match uuid, p_scorer uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.manages_match(p_match) then raise exception 'you do not manage this match' using errcode = '42501'; end if;
  if p_scorer is not null and not exists (select 1 from auth.users u where u.id = p_scorer) then
    raise exception 'unknown user' using errcode = '23514';
  end if;
  update public.matches set scorer_id = p_scorer, updated_at = clock_timestamp() where id = p_match;
  if not found then raise exception 'match not found' using errcode = 'P0002'; end if;
end $$;

create function public.assign_scorer_by_email(p_match uuid, p_email text) returns void
language sql security definer set search_path = '' as $$
  select public.assign_scorer(p_match, case when nullif(trim(coalesce(p_email, '')), '') is null then null else public.user_by_email(p_email) end)
$$;

create function public.assign_coach_by_email(p_team uuid, p_email text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_user uuid;
begin
  if not public.manages_team(p_team) then raise exception 'you do not manage this team' using errcode = '42501'; end if;
  v_user := public.user_by_email(p_email);
  insert into public.coach_assignments (user_id, team_id) values (v_user, p_team) on conflict do nothing;
end $$;

create function public.unassign_coach(p_team uuid, p_user uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.manages_team(p_team) then raise exception 'you do not manage this team' using errcode = '42501'; end if;
  delete from public.coach_assignments where team_id = p_team and user_id = p_user;
end $$;

create function public.add_tournament_organizer(p_tournament uuid, p_email text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_user uuid := public.user_by_email(p_email);
begin
  if not public.manages_tournament(p_tournament) then raise exception 'you do not manage this tournament' using errcode = '42501'; end if;
  if not exists (select 1 from public.organizers o where o.user_id = v_user and o.revoked_at is null and o.gdpr_accepted_at is not null) then
    raise exception 'that person is not an active organizer' using errcode = '23514';
  end if;
  insert into public.tournament_organizers (tournament_id, user_id, added_by) values (p_tournament, v_user, auth.uid()) on conflict do nothing;
  perform public.audit('tournament_organizer_add', jsonb_build_object('tournament', p_tournament, 'user', v_user));
end $$;

-- A scorer (or the manager) publishes what spectators may see; spectators never get table access.
create function public.publish_public_info(p_match uuid, p_info jsonb) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not (public.manages_match(p_match) or exists (select 1 from public.matches m where m.id = p_match and m.scorer_id = auth.uid())) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  update public.matches set public_info = coalesce(p_info, '{}'::jsonb), updated_at = clock_timestamp() where id = p_match;
end $$;

create or replace function public.create_share(p_match uuid, p_expires timestamptz default null) returns text
language plpgsql security definer set search_path = '' as $$
declare v_token text;
begin
  if not (public.manages_match(p_match) or exists (select 1 from public.matches m where m.id = p_match and m.scorer_id = auth.uid())) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  insert into public.match_shares (match_id, created_by, expires_at) values (p_match, auth.uid(), p_expires) returning token into v_token;
  perform public.audit('share_create', jsonb_build_object('match', p_match));
  return v_token;
end $$;

create or replace function public.revoke_share(p_token text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_match uuid;
begin
  select s.match_id into v_match from public.match_shares s where s.token = p_token;
  if v_match is null or not (public.manages_match(v_match) or exists (select 1 from public.matches m where m.id = v_match and m.scorer_id = auth.uid())) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  update public.match_shares set revoked_at = now() where token = p_token and revoked_at is null;
  perform public.audit('share_revoke', jsonb_build_object('match', v_match));
end $$;

-- ---------------------------------------------------------------------------
-- 7. A match may only use teams of its own organizer
-- ---------------------------------------------------------------------------
create function public.trg_match_teams() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_team uuid;
begin
  if public.is_admin() then return new; end if;
  foreach v_team in array array[new.home_team_id, new.away_team_id] loop
    if v_team is not null and not exists (
         select 1 from public.teams t
         where t.id = v_team and (t.owner is not distinct from new.owner
               or (t.tournament_id is not null and t.tournament_id = new.tournament_id))) then
      raise exception 'a match can only use teams of the same organizer' using errcode = '23514';
    end if;
  end loop;
  return new;
end $$;
create trigger match_teams before insert or update of home_team_id, away_team_id on public.matches
  for each row execute function public.trg_match_teams();

-- Publishing under a club needs a club on the organizer's own record, with the authority confirmed.
create function public.trg_check_club() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.club is null or public.is_admin() then return new; end if;
  if not exists (select 1 from public.organizers o
                 where o.user_id = auth.uid() and o.revoked_at is null and o.gdpr_accepted_at is not null
                   and o.club_name = new.club and o.club_authority_confirmed_at is not null) then
    raise exception 'you can only publish under the club or association you registered and confirmed' using errcode = '42501';
  end if;
  return new;
end $$;
create trigger tournaments_club before insert on public.tournaments for each row execute function public.trg_check_club();
create trigger matches_club     before insert on public.matches     for each row execute function public.trg_check_club();
create trigger teams_club       before insert on public.teams       for each row execute function public.trg_check_club();

drop trigger assignment_role on public.coach_assignments;
drop function public.trg_assignment_role();

-- ---------------------------------------------------------------------------
-- 8. Replace the event functions' global-role checks (the assignment itself is the permission)
-- ---------------------------------------------------------------------------
create or replace function public.push_official_events(p_match uuid, p_device text, p_events jsonb)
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
  if not found or v_match.scorer_id is distinct from v_uid then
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

create or replace function public.push_coach_events(p_match uuid, p_team uuid, p_device text, p_events jsonb)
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
  if not exists (select 1 from public.coach_assignments a where a.user_id = v_uid and a.team_id = p_team) then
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

-- ---------------------------------------------------------------------------
-- 9. Policies
-- ---------------------------------------------------------------------------
drop policy matches_select on public.matches;
drop policy matches_insert on public.matches;
drop policy matches_update on public.matches;
create policy matches_select on public.matches for select to authenticated
  using ((select public.can_read_match(id)));
create policy matches_insert on public.matches for insert to authenticated
  with check (
    (select public.is_admin())
    or ((select public.is_organizer()) and owner = (select auth.uid())
        and (scorer_id is null or scorer_id = (select auth.uid()))
        and (tournament_id is null or (select public.manages_tournament(tournament_id))))
  );
create policy matches_update on public.matches for update to authenticated
  using ((select public.manages_match(id))) with check ((select public.manages_match(id)));

drop policy tournaments_select on public.tournaments;
drop policy tournaments_insert on public.tournaments;
drop policy tournaments_update on public.tournaments;
create policy tournaments_select on public.tournaments for select to authenticated
  using ((select public.manages_tournament(id))
         or exists (select 1 from public.matches m where m.tournament_id = tournaments.id));  -- matches RLS applies
create policy tournaments_insert on public.tournaments for insert to authenticated
  with check ((select public.is_admin()) or ((select public.is_organizer()) and owner = (select auth.uid())));
create policy tournaments_update on public.tournaments for update to authenticated
  using ((select public.manages_tournament(id))) with check ((select public.manages_tournament(id)));

drop policy teams_select on public.teams;
create policy teams_select on public.teams for select to authenticated
  using ((select public.manages_team(id)) or id in (select public.my_teams())
         or id in (select m.home_team_id from public.matches m where m.scorer_id = (select auth.uid()))
         or id in (select m.away_team_id from public.matches m where m.scorer_id = (select auth.uid())));
create policy teams_insert on public.teams for insert to authenticated
  with check ((select public.is_organizer()) and owner = (select auth.uid())
              and (tournament_id is null or (select public.manages_tournament(tournament_id))));
create policy teams_update on public.teams for update to authenticated
  using ((select public.manages_team(id))) with check ((select public.manages_team(id)));
create policy teams_delete on public.teams for delete to authenticated
  using ((select public.manages_team(id)));

drop policy assignments_select on public.coach_assignments;
create policy assignments_select on public.coach_assignments for select to authenticated
  using (user_id = (select auth.uid()) or (select public.manages_team(team_id)));

drop policy shares_select on public.match_shares;
create policy shares_select on public.match_shares for select to authenticated
  using ((select public.manages_match(match_id))
         or exists (select 1 from public.matches m where m.id = match_shares.match_id and m.scorer_id = (select auth.uid())));

alter table public.terms_versions        enable row level security;
alter table public.organizers            enable row level security;
alter table public.tournament_organizers enable row level security;
create policy terms_select on public.terms_versions for select to authenticated using (true);
create policy organizers_select on public.organizers for select to authenticated
  using (user_id = (select auth.uid()) or appointed_by = (select auth.uid()) or (select public.is_admin()));
create policy tournament_organizers_select on public.tournament_organizers for select to authenticated
  using (user_id = (select auth.uid()) or (select public.manages_tournament(tournament_id)));

-- ---------------------------------------------------------------------------
-- 10. Grants (0001 took everything back by default)
-- ---------------------------------------------------------------------------
grant select on public.terms_versions, public.organizers, public.tournament_organizers to authenticated;

-- Organizers write tournaments, teams and matches directly (the policies check ownership); nothing else is written directly.
revoke insert, update on public.tournaments from authenticated;
grant update (data, updated_at) on public.tournaments to authenticated;  -- 0001 allowed every column: owner and club must never change
grant insert (id, owner, club, data, updated_at) on public.tournaments to authenticated;
grant insert (id, name, owner, club, tournament_id) on public.teams to authenticated;
grant update (name, tournament_id) on public.teams to authenticated;
grant delete on public.teams to authenticated;
revoke insert, update on public.matches from authenticated;
grant insert (id, tournament_id, info, scorer_id, home_team_id, away_team_id, status, updated_at, owner, club) on public.matches to authenticated;
grant update (tournament_id, info, home_team_id, away_team_id, status, updated_at) on public.matches to authenticated;  -- public_info only through publish_public_info()

-- Profiles, event types and coach assignments are written by the platform admin in the SQL editor / dashboard,
-- or through the functions above. (0001 let an admin write them from the app; that is removed.)
revoke insert, update, delete on public.profiles, public.coach_assignments, public.event_types from authenticated;

grant execute on function
  public.is_organizer(), public.manages_tournament(uuid), public.manages_match(uuid), public.manages_team(uuid),
  public.appoint_organizer(text), public.accept_organizer_terms(text, text, boolean), public.set_organizer_club(text, boolean),
  public.revoke_organizer(uuid), public.assign_scorer(uuid, uuid), public.assign_scorer_by_email(uuid, text),
  public.assign_coach_by_email(uuid, text), public.unassign_coach(uuid, uuid), public.add_tournament_organizer(uuid, text),
  public.publish_public_info(uuid, jsonb), public.create_share(uuid, timestamptz), public.revoke_share(text),
  public.push_official_events(uuid, text, jsonb)
  to authenticated;

-- Only scorer data is shared online for now. A coach's scouting stays on their device: the function that would store it
-- (and the coach_events table behind it) stays in place but nobody can call it. To enable it later:
--   grant execute on function public.push_coach_events(uuid, uuid, text, jsonb) to authenticated;
revoke execute on function public.push_coach_events(uuid, uuid, text, jsonb) from authenticated, anon, public;

commit;

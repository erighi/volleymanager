-- Permission tests for migrations 0001 + 0002. Run on a scratch database (needs the Supabase stubs or a real
-- Supabase dev project): psql -v ON_ERROR_STOP=1 -f supabase/tests/0002_organizers.test.sql
-- Each check raises an exception when it fails; a clean run prints "ALL PASSED".
create schema if not exists t;
grant usage on schema t to authenticated, anon;

create or replace function t.as_user(p_name text) returns void language plpgsql as $$
begin
  execute 'reset role';
  perform set_config('request.jwt.claim.sub', coalesce((select id::text from auth.users where email = p_name || '@x.test'), ''), false);
  execute 'set role authenticated';
end $$;
create or replace function t.as_anon() returns void language plpgsql as $$
begin execute 'reset role'; perform set_config('request.jwt.claim.sub', '', false); execute 'set role anon'; end $$;
create or replace function t.fails(p_sql text, p_label text) returns void language plpgsql as $$
begin
  begin execute p_sql; exception when others then return; end;
  raise exception 'EXPECTED TO FAIL: %', p_label;
end $$;
create or replace function t.ok(p_sql text, p_label text) returns void language plpgsql as $$
begin
  begin execute p_sql; exception when others then raise exception 'EXPECTED TO WORK: % (%)', p_label, sqlerrm; end;
end $$;
create or replace function t.count_is(p_sql text, p_expected bigint, p_label text) returns void language plpgsql as $$
declare n bigint;
begin
  execute 'select count(*) from (' || p_sql || ') q' into n;
  if n <> p_expected then raise exception 'COUNT % <> % for: %', n, p_expected, p_label; end if;
end $$;
grant execute on all functions in schema t to authenticated, anon;

reset role;
insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-0000000000a1', 'admin@x.test'), ('00000000-0000-4000-8000-0000000000b1', 'org@x.test'),
  ('00000000-0000-4000-8000-0000000000b2', 'org2@x.test'),  ('00000000-0000-4000-8000-0000000000c1', 'scorer@x.test'),
  ('00000000-0000-4000-8000-0000000000d1', 'coach@x.test'), ('00000000-0000-4000-8000-0000000000e1', 'stranger@x.test');
update public.profiles set role = 'admin' where user_id = '00000000-0000-4000-8000-0000000000a1';
select t.count_is('select 1 from public.profiles', 6, 'every account got a profile automatically');

-- ---- who may publish: appointed organizers who accepted the terms ---------------------------------
select t.as_user('stranger');
select t.fails($$insert into public.tournaments (owner, data) values (auth.uid(), '{}')$$, 'a plain user cannot publish a tournament');
select t.fails($$select public.appoint_organizer('org@x.test')$$, 'a plain user cannot appoint organizers');

select t.as_user('admin');
select t.ok($$select public.appoint_organizer('org@x.test')$$, 'admin appoints an organizer');
select t.fails($$select public.appoint_organizer('nobody@x.test')$$, 'appointing an unknown email fails');
select t.fails($$select public.appoint_organizer('org@x.test')$$, 'appointing twice fails');

select t.as_user('org');
select t.fails($$insert into public.tournaments (owner, data) values (auth.uid(), '{}')$$, 'appointed but terms not accepted: not active yet');
select t.fails($$select public.accept_organizer_terms('old-terms')$$, 'only the current terms can be accepted');
select t.fails($$select public.accept_organizer_terms('2026-12-draft', 'Volley Club', false)$$, 'a club needs the confirmation of authority');
select t.ok($$select public.accept_organizer_terms('2026-12-draft', 'Volley Club', true)$$, 'accept with club and authority');
select t.ok($$insert into public.tournaments (id, owner, data) values ('00000000-0000-4000-8000-0000000000f1', auth.uid(), '{"name":"Open"}')$$, 'active organizer publishes a tournament');
select t.fails($$insert into public.tournaments (owner, data) values ('00000000-0000-4000-8000-0000000000b2', '{}')$$, 'cannot publish in someone else''s name');
select t.fails($$update public.organizers set club_name = 'Hacked'$$, 'organizer rows are not directly writable');
select t.fails($$select public.set_organizer_club('Other Club', false)$$, 'changing the club needs the confirmation again');
select t.ok($$select public.set_organizer_club('Other Club', true)$$, 'changing the club with confirmation');

-- an organizer appoints another organizer
select t.ok($$select public.appoint_organizer('org2@x.test')$$, 'an organizer appoints another organizer');
select t.as_user('org2');
select t.ok($$select public.accept_organizer_terms('2026-12-draft')$$, 'second organizer accepts, no club');
select t.as_user('admin');
select t.count_is($$select 1 from public.organizers where club_name is null and club_authority_confirmed_at is null$$, 1, 'no club, no confirmation recorded');

-- ---- ownership: teams, match, assignment ----------------------------------------------------------
select t.as_user('org');
select t.ok($$insert into public.teams (id, name, owner) values ('00000000-0000-4000-8000-000000000011', 'Falcons', auth.uid()), ('00000000-0000-4000-8000-000000000012', 'Wolves', auth.uid())$$, 'organizer creates teams');
select t.ok($$insert into public.matches (id, owner, tournament_id, info, home_team_id, away_team_id) values ('00000000-0000-4000-8000-0000000000aa', auth.uid(), '00000000-0000-4000-8000-0000000000f1', '{"x":1}', '00000000-0000-4000-8000-000000000011', '00000000-0000-4000-8000-000000000012')$$, 'organizer publishes a match with its teams');
select t.fails($$insert into public.matches (owner, scorer_id) values (auth.uid(), '00000000-0000-4000-8000-0000000000c1')$$, 'cannot create a match already assigned to someone else');
select t.ok($$select public.assign_scorer_by_email('00000000-0000-4000-8000-0000000000aa', 'scorer@x.test')$$, 'assign a scorer by email');
select t.ok($$select public.assign_coach_by_email('00000000-0000-4000-8000-000000000011', 'coach@x.test')$$, 'assign a coach to a team by email');
select t.fails($$select public.assign_coach_by_email('00000000-0000-4000-8000-000000000011', 'ghost@x.test')$$, 'unknown email');

select t.as_user('org2');
select t.count_is('select 1 from public.matches', 0, 'another organizer cannot see it');
select t.count_is('select 1 from public.tournaments', 0, 'nor the tournament');
select t.fails($$select public.assign_scorer_by_email('00000000-0000-4000-8000-0000000000aa', 'org2@x.test')$$, 'nor assign a scorer to it');
select t.ok($$insert into public.teams (id, name, owner) values ('00000000-0000-4000-8000-000000000021', 'Eagles', auth.uid())$$, 'org2 has own team');
select t.fails($$insert into public.matches (owner, home_team_id) values (auth.uid(), '00000000-0000-4000-8000-000000000011')$$, 'cannot use another organizer''s team');

-- personal vs club: fixed at publishing, and only the registered club can be used
select t.as_user('org');
select t.ok($$insert into public.tournaments (id, owner, club, data) values ('00000000-0000-4000-8000-0000000000f2', auth.uid(), 'Other Club', '{}')$$, 'publish under the registered club');
select t.fails($$insert into public.tournaments (owner, club, data) values (auth.uid(), 'Somebody Else FC', '{}')$$, 'cannot publish under a club that is not yours');
select t.ok($$insert into public.tournaments (id, owner, data) values ('00000000-0000-4000-8000-0000000000f3', auth.uid(), '{}')$$, 'personal needs no club');
select t.fails($$update public.tournaments set club = null where id = '00000000-0000-4000-8000-0000000000f2'$$, 'club cannot be changed afterwards');
select t.fails($$update public.tournaments set owner = '00000000-0000-4000-8000-0000000000b2' where id = '00000000-0000-4000-8000-0000000000f2'$$, 'owner cannot be changed either');
select t.as_user('org2');
select t.fails($$insert into public.tournaments (owner, club, data) values (auth.uid(), 'Other Club', '{}')$$, 'an organizer without that club cannot use its name');

-- ---- the scorer ----------------------------------------------------------------------------------------
select t.as_user('scorer');
select t.count_is('select 1 from public.matches', 1, 'the scorer sees the assigned match');
select t.count_is('select 1 from public.teams', 2, 'and its two teams');
select t.ok($$update public.matches set info = '{"hacked":true}' where id = '00000000-0000-4000-8000-0000000000aa'$$, 'the update runs but RLS filters the row');
select t.count_is($$select 1 from public.matches where info ? 'hacked'$$, 0, 'the scorer could not change the match info');
select t.count_is($$select 1 from public.push_official_events('00000000-0000-4000-8000-0000000000aa', 'phone', '[{"id":"e1","type":"toss","t":1},{"id":"e2","type":"startSet","t":2},{"id":"e3","type":"point","t":3},{"id":"e4","type":"note","t":4}]'::jsonb) where outcome = 'accepted'$$, 3, 'three official events accepted');
select t.count_is($$select 1 from public.push_official_events('00000000-0000-4000-8000-0000000000aa', 'phone', '[{"id":"e4","type":"note","t":4}]'::jsonb) where outcome = 'rejected' and reason = 'type_not_allowed'$$, 1, 'a coach-only type is rejected');
select t.count_is($$select 1 from public.push_official_events('00000000-0000-4000-8000-0000000000aa', 'phone', '[{"id":"e3","type":"point","t":3}]'::jsonb) where outcome = 'duplicate'$$, 1, 'a repeat is a duplicate');
select t.fails($$update public.official_events set type = 'point'$$, 'events cannot be changed');
select t.fails($$delete from public.official_events$$, 'or deleted');
select t.fails($$insert into public.official_events (match_id, seq, event_id, type, t) values ('00000000-0000-4000-8000-0000000000aa', 99, 'x', 'point', 1)$$, 'nor inserted directly');
select t.ok($$select public.publish_public_info('00000000-0000-4000-8000-0000000000aa', '{"home":{"name":"Falcons"}}')$$, 'the scorer publishes the public info');
select t.fails($$select public.assign_scorer_by_email('00000000-0000-4000-8000-0000000000aa', 'scorer@x.test')$$, 'the scorer cannot reassign');
select t.count_is('select 1 from public.official_events', 3, 'the scorer reads the stream');

-- ---- the coach -----------------------------------------------------------------------------------------
select t.as_user('coach');
select t.count_is('select 1 from public.matches', 1, 'the coach sees the match of their team');
select t.count_is('select 1 from public.official_events', 3, 'and reads the official stream');
select t.fails($$select * from public.push_official_events('00000000-0000-4000-8000-0000000000aa', 'x', '[{"id":"z","type":"point","t":1}]'::jsonb)$$, 'a coach cannot write official events');
select t.count_is($$select 1 from public.push_coach_events('00000000-0000-4000-8000-0000000000aa', '00000000-0000-4000-8000-000000000011', 'tablet', '[{"id":"c1","type":"scout","t":5},{"id":"c2","type":"note","t":6}]'::jsonb) where outcome = 'accepted'$$, 2, 'coach writes to the coach stream');
select t.fails($$select * from public.push_coach_events('00000000-0000-4000-8000-0000000000aa', '00000000-0000-4000-8000-000000000012', 'tablet', '[]'::jsonb)$$, 'not for the other team');
select t.count_is('select 1 from public.coach_events', 2, 'the coach reads own events');
select t.count_is('select 1 from public.match_shares', 0, 'the coach sees no share tokens');
select t.fails($$select public.create_share('00000000-0000-4000-8000-0000000000aa')$$, 'a coach cannot create share links');

-- ---- the outsider and spectators --------------------------------------------------------------------------
select t.as_user('stranger');
select t.count_is('select 1 from public.matches', 0, 'an outsider sees no match');
select t.count_is('select 1 from public.official_events', 0, 'no events');
select t.count_is('select 1 from public.coach_events', 0, 'no coach data');
select t.fails($$select * from public.push_official_events('00000000-0000-4000-8000-0000000000aa', 'x', '[]'::jsonb)$$, 'cannot write');

select t.as_user('scorer');
select t.ok($$create temp table tok as select public.create_share('00000000-0000-4000-8000-0000000000aa') as token$$, 'the scorer makes a share link');
grant select on tok to anon;
select t.as_anon();
select t.fails($$select * from public.official_events$$, 'a spectator has no table access');
select t.count_is($$select 1 from public.spectator_events((select token from tok))$$, 3, 'a spectator sees the public events by token');
select t.count_is($$select 1 from public.spectator_match((select token from tok)) where public_info ? 'home'$$, 1, 'and the published info');
select t.count_is($$select 1 from public.spectator_events('wrong-token')$$, 0, 'a wrong token gives nothing');

-- ---- revoking ----------------------------------------------------------------------------------------
select t.as_user('stranger');
select t.fails($$select public.revoke_organizer('00000000-0000-4000-8000-0000000000b2')$$, 'a stranger cannot revoke');
select t.as_user('org2');
select t.fails($$select public.revoke_organizer('00000000-0000-4000-8000-0000000000b1')$$, 'org2 did not appoint org, cannot revoke');
select t.as_user('org');
select t.ok($$select public.revoke_organizer('00000000-0000-4000-8000-0000000000b2')$$, 'org revokes the organizer they appointed');
select t.as_user('org2');
select t.fails($$insert into public.teams (name, owner) values ('Late', auth.uid())$$, 'a revoked organizer can no longer publish');
select t.as_user('org');
select t.ok($$select public.assign_scorer_by_email('00000000-0000-4000-8000-0000000000aa', 'scorer@x.test')$$, 'the owner is unaffected');
select t.ok($$select public.add_tournament_organizer('00000000-0000-4000-8000-0000000000f1', 'org@x.test')$$, 'self as co-organizer is harmless');
select t.fails($$select public.add_tournament_organizer('00000000-0000-4000-8000-0000000000f1', 'scorer@x.test')$$, 'a co-organizer must be an active organizer');

-- ---- audit -----------------------------------------------------------------------------------------
select t.as_user('org');
select t.count_is('select 1 from public.audit_log', 0, 'organizers cannot read the audit log');
select t.as_user('admin');
select t.count_is($$select 1 from public.audit_log where action in ('organizer_appoint','organizer_accept','organizer_revoke','assign_scorer','share_create')$$, 7, 'the admin reads the audit trail');

reset role;
select 'ALL PASSED' as result;

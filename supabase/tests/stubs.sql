-- Minimal stand-ins for the parts of Supabase the migrations use (local testing only, never run on Supabase).
do $$ begin create role anon nologin; exception when duplicate_object then null; end $$;
do $$ begin create role authenticated nologin; exception when duplicate_object then null; end $$;
create schema auth;
create table auth.users (id uuid primary key default gen_random_uuid(), email text unique);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
create schema realtime;
create table realtime.sent (payload jsonb, event text, topic text);
create function realtime.send(p jsonb, e text, t text, priv boolean) returns void language sql as $$ insert into realtime.sent values (p,e,t) $$;
create publication supabase_realtime;
grant usage on schema public, auth to anon, authenticated;
grant execute on function auth.uid() to anon, authenticated;

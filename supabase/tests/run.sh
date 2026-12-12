#!/bin/sh
# Applies the migrations to a scratch Postgres (with minimal stand-ins for Supabase's auth and realtime schemas)
# and runs the permission tests. Usage: PGHOST=... PGPORT=... PGUSER=postgres sh supabase/tests/run.sh
set -e
DIR=$(dirname "$0")
psql -q -d postgres -c 'drop database if exists vk_test' -c 'create database vk_test'
psql -q -v ON_ERROR_STOP=1 -d vk_test -f "$DIR/stubs.sql"
for f in "$DIR"/../migrations/*.sql; do psql -q -v ON_ERROR_STOP=1 -d vk_test -f "$f"; done
psql -q -t -v ON_ERROR_STOP=1 -d vk_test -f "$DIR/0002_organizers.test.sql" | grep -E "ALL PASSED|ERROR" || true

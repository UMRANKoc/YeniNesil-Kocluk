-- Supabase projesinin boş hâlinden bu testlere yeten kadarı.
-- Kaynak: github.com/supabase/postgres, migrations/db/init-scripts
create role postgres login createdb createrole bypassrls;
create role anon nologin noinherit;
create role authenticated nologin noinherit;
create role service_role nologin noinherit bypassrls;
create role supabase_auth_admin nologin noinherit createrole;
grant anon, authenticated, service_role to postgres;

grant all on database kocluk to postgres;
alter schema public owner to postgres;
grant usage on schema public to anon, authenticated, service_role;

-- Eski Supabase projelerinde yeni tablolar kendiliğinden herkese açılır. En kötü hâl denenir.
alter default privileges for role postgres in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges for role postgres in schema public grant all on functions to anon, authenticated, service_role;
alter default privileges for role postgres in schema public grant all on sequences to anon, authenticated, service_role;

create schema auth authorization supabase_auth_admin;
create table auth.users (id uuid primary key default gen_random_uuid(), email varchar(255) unique, encrypted_password varchar(255));
alter table auth.users owner to supabase_auth_admin;
grant usage on schema auth to anon, authenticated, service_role, postgres;
grant all on auth.users to postgres;

create function auth.jwt() returns jsonb language sql stable
as $$ select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb $$;
create function auth.uid() returns uuid language sql stable
as $$ select nullif(auth.jwt() ->> 'sub', '')::uuid $$;

-- Kasa ve dışarı istek: giden istek tabloya yazılır.
create schema vault authorization postgres;
create schema net authorization postgres;
create table vault.decrypted_secrets (name text, decrypted_secret text);
create table net.giden (url text, body jsonb, headers jsonb);
create function net.http_post(url text, body jsonb, headers jsonb, timeout_milliseconds int) returns bigint language sql as $$ insert into net.giden values (url, body, headers) returning 1::bigint $$;
alter table vault.decrypted_secrets owner to postgres;
alter table net.giden owner to postgres;

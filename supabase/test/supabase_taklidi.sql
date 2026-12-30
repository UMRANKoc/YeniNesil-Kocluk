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
create table vault.secrets (id uuid primary key default gen_random_uuid(), name text unique, secret text);
create view vault.decrypted_secrets as select id, name, secret as decrypted_secret from vault.secrets;
create function vault.create_secret(new_secret text, new_name text) returns uuid language sql as $$ insert into vault.secrets (name, secret) values (new_name, new_secret) returning id $$;
create function vault.update_secret(secret_id uuid, new_secret text) returns void language sql as $$ update vault.secrets set secret = new_secret where id = secret_id $$;
create table net.giden (url text, body jsonb, headers jsonb);
create function net.http_post(url text, body jsonb, headers jsonb, timeout_milliseconds int) returns bigint language sql as $$ insert into net.giden values (url, body, headers) returning 1::bigint $$;
alter table vault.secrets owner to postgres;
alter view vault.decrypted_secrets owner to postgres;
alter table net.giden owner to postgres;

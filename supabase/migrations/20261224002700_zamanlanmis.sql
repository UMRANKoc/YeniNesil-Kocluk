-- Özetin sayıları veliye açılınca donar. Günlük işler kendiliğinden çalışır.

-- ---------------------------------------------------------------- donan özet

create table gizli.donan_ozet (
  program_id uuid primary key references public.haftalik_program (id) on delete cascade,
  sayim jsonb not null,
  dondu_at timestamptz not null default now()
);
alter table gizli.donan_ozet enable row level security;

create function gizli.hafta_sayimi(p_program uuid) returns jsonb
language sql stable security definer set search_path = ''
as $$
  with g as (
    -- Aynı hafta içinde devredilen iş bir kez sayılır. Günü gelmeden silinen iş sayılmaz.
    select case
      when x.silindi_at is not null then 'cikarildi'
      when i.durum in ('mazeretli', 'islenmedi') then i.durum
      when i.durum = 'yapildi' and x.tur in ('test', 'deneme') and i.dogru is null then 'sonucsuz'
      when i.durum = 'yapildi' then 'yapildi'
      when i.durum = 'yarim' then 'yarim'
      when y.gecti then 'devredildi'
      else 'bekliyor' end as durum,
      x.silindi_at is null and i.durum = 'yarim' and y.gecti as yarim_gecti
    from public.gorev x
    left join public.gorev_isareti i on i.gorev_id = x.id
    cross join lateral (select exists (select 1 from public.gorev y where y.onceki_id = x.id and y.silindi_at is null) as gecti) y
    where x.program_id = p_program and (x.silindi_at is null or (x.silindi_at at time zone 'Europe/Istanbul')::date > x.gun)
      and not exists (
        select 1 from public.gorev y where y.onceki_id = x.id and y.program_id = x.program_id and y.silindi_at is null
      )
  )
  select jsonb_build_object('hepsi', count(*), 'say', coalesce(jsonb_object_agg(durum, n) filter (where durum is not null), '{}'), 'yarim_gecen', count(*) filter (where yarim_gecti))
  from (select durum, yarim_gecti, count(*) over (partition by durum) as n from g) x
$$;

-- Pazartesi 18.00'de çağrılır, günlük iş kaçanı tamamlar. Donan özet bir daha değişmez.
create function sunucu.ozetleri_dondur() returns void
language sql set search_path = ''
as $$
  insert into gizli.donan_ozet (program_id, sayim)
  select p.id, gizli.hafta_sayimi(p.id) from public.haftalik_program p
  where p.gonderildi_at is not null and (p.hafta_basi + 7 + time '18:00') at time zone 'Europe/Istanbul' <= now()
    and not exists (select 1 from gizli.donan_ozet d where d.program_id = p.id)
  on conflict do nothing
$$;

create or replace function public.veli_haftalik_ozet(p_ogrenci uuid, p_hafta date)
returns table (
  gonderildi date, aciklama text, acilis timestamptz, acildi boolean, planlanan int,
  yapilan int, sonucu_girilmedi int, yarim int, devredilen int, cikarilan int, mazeretli int, islenmeyen int, bekleyen int,
  yarim_devredilen int
)
language sql stable security definer set search_path = ''
as $$
  with p as (
    select hp.*, x.acilis, x.acilis <= now() as acildi
    from public.haftalik_program hp
    cross join lateral (
      select case gizli.rolum()
        when 'veli' then (hp.hafta_basi + 7 + time '18:00') at time zone 'Europe/Istanbul'
        when 'ogrenci' then (hp.hafta_basi + 7 + time '08:00') at time zone 'Europe/Istanbul'
        else hp.gonderildi_at end as acilis
    ) x
    where hp.ogrenci_id = p_ogrenci and hp.hafta_basi = p_hafta and hp.gonderildi_at is not null
      and gizli.veli_ekrani(p_ogrenci)
  ), s as (
    -- Koç bugünkü hâlini görür, veli ve öğrenci açıldığı andaki sayıları.
    select x.sayim -> 'say' as say, (x.sayim ->> 'hepsi')::int as hepsi, (x.sayim ->> 'yarim_gecen')::int as yarim_gecen from p
    cross join lateral (select coalesce(case when gizli.rolum() in ('veli', 'ogrenci') then (select d.sayim from gizli.donan_ozet d where d.program_id = p.id) end, gizli.hafta_sayimi(p.id)) as sayim) x
  )
  select (p.gonderildi_at at time zone 'Europe/Istanbul')::date,
    case when gizli.rolum() <> 'veli' or gizli.veliye_acilis(greatest(p.gonderildi_at, p.aciklama_at)) <= now() then p.aciklama end,
    p.acilis, p.acildi,
    -- Açılana dek gönderilen plandaki sayı: aradaki fark, hafta içinde silineni ele verir.
    case when p.acildi then s.hepsi else jsonb_array_length(p.veli_plani) end,
    case when p.acildi then coalesce((s.say ->> 'yapildi')::int, 0) end,
    case when p.acildi then coalesce((s.say ->> 'sonucsuz')::int, 0) end,
    case when p.acildi then coalesce((s.say ->> 'yarim')::int, 0) end,
    case when p.acildi then coalesce((s.say ->> 'devredildi')::int, 0) end,
    case when p.acildi then coalesce((s.say ->> 'cikarildi')::int, 0) end,
    case when p.acildi then coalesce((s.say ->> 'mazeretli')::int, 0) end,
    case when p.acildi then coalesce((s.say ->> 'islenmedi')::int, 0) end,
    case when p.acildi then coalesce((s.say ->> 'bekliyor')::int, 0) end,
    case when p.acildi then s.yarim_gecen end
  from p, s
$$;

-- ---------------------------------------------------------------- zamanlanmış işler

-- İşlevin adresi ve gizli anahtar Supabase'in kasasında durur: islev_adresi (https://….supabase.co/functions/v1) ve islev_anahtari.
create function sunucu.islevi_cagir(p_islev text, p_is text) returns void
language plpgsql set search_path = ''
as $$
declare
  v_adres text;
  v_anahtar text;
begin
  select max(decrypted_secret) filter (where name = 'islev_adresi'), max(decrypted_secret) filter (where name = 'islev_anahtari')
  into v_adres, v_anahtar from vault.decrypted_secrets;
  if v_adres is null or v_anahtar is null then raise exception 'Kasada islev_adresi ve islev_anahtari yok'; end if;
  perform net.http_post(
    url => rtrim(v_adres, '/') || '/' || p_islev,
    body => jsonb_build_object('is', p_is),
    headers => jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer ' || v_anahtar),
    timeout_milliseconds => 60000);
end $$;

revoke all on gizli.donan_ozet from public, anon, authenticated;
grant all on gizli.donan_ozet to service_role;
revoke execute on function gizli.hafta_sayimi(uuid), sunucu.ozetleri_dondur(), sunucu.islevi_cagir(text, text) from public, anon, authenticated;
grant execute on function gizli.hafta_sayimi(uuid), sunucu.ozetleri_dondur(), sunucu.islevi_cagir(text, text) to service_role;

-- Saatler UTC: İstanbul 3 saat ileridedir. Zamanlayıcısı olmayan deneme veritabanında bu bölüm atlanır.
do $do$
begin
  if (select count(*) from pg_available_extensions where name in ('pg_cron', 'pg_net')) < 2 then return; end if;
  create extension if not exists pg_cron;
  create extension if not exists pg_net;
  perform cron.schedule('ozet-dondur', '0 15 * * 1', 'select sunucu.ozetleri_dondur()');
  perform cron.schedule('gunluk', '15 0 * * *', 'select sunucu.yonetim_gunluk()');
  perform cron.schedule('dosya-temizle', '30 0 * * *', $$select sunucu.islevi_cagir('dosya', 'temizle')$$);
  perform cron.schedule('video-yenile', '45 0 * * *', $$select sunucu.islevi_cagir('videolar', 'yenile')$$);
end $do$;

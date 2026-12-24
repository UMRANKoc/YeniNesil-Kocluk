-- Haftalık yoklama: her soru geçilebilir, koç okudum diyene kadar yanıt değiştirilebilir.

alter table public.yoklama
  alter column uyku drop not null,
  alter column stres drop not null,
  alter column odak drop not null,
  alter column motivasyon drop not null,
  add constraint yoklama_bos_degil check (coalesce(uyku, stres, odak, motivasyon) is not null),
  add column degisti boolean not null default false;

drop policy ekle on public.yoklama;
revoke insert on public.yoklama from authenticated;
drop function public.yoklama_bekleyen();
drop function public.yoklama_oku(uuid);
drop function public.yoklama_karar_ver(uuid, text);

-- false: koç okudu, yanıt artık değişmez.
create function public.yoklama_yaz(p_uyku int, p_stres int, p_odak int, p_motivasyon int) returns boolean
language plpgsql security definer set search_path = ''
as $$
declare
  v_ben uuid := gizli.ben_ogrenci();
  v_hafta date := date_trunc('week', gizli.bugun())::date;
  y public.yoklama;
begin
  perform gizli.yetki(v_ben is not null and gizli.riza_var(v_ben, 'yoklama'));
  if coalesce(p_uyku, p_stres, p_odak, p_motivasyon) is null then raise exception 'En az bir soruyu yanıtla'; end if;
  if least(p_uyku, p_stres, p_odak, p_motivasyon) < 1 or greatest(p_uyku, p_stres, p_odak, p_motivasyon) > 10 then raise exception 'Yanıt 1 ile 10 arasında olmalı'; end if;
  select * into y from public.yoklama where ogrenci_id = v_ben and hafta_basi = v_hafta for update;
  if found then
    if exists (select 1 from public.yoklama_karari where yoklama_id = y.id) then return false; end if;
    -- Yeniden gelen aynı istek "değişti" sayılmaz.
    if (y.uyku, y.stres, y.odak, y.motivasyon) is distinct from (p_uyku, p_stres, p_odak, p_motivasyon) then
      update public.yoklama set uyku = p_uyku, stres = p_stres, odak = p_odak, motivasyon = p_motivasyon, gonderildi_at = now(), degisti = true where id = y.id;
    end if;
    return true;
  end if;
  insert into public.yoklama (ogrenci_id, hafta_basi, uyku, stres, odak, motivasyon) values (v_ben, v_hafta, p_uyku, p_stres, p_odak, p_motivasyon);
  return true;
end $$;

-- Öğrencinin bu haftaki yanıtı. Okundu, koçun kararıyla yazar; yalnız baktıysa yazmaz.
create function public.yoklamam() returns table (yanit int[], okundu boolean)
language sql stable security definer set search_path = ''
as $$
  select array[y.uyku, y.stres, y.odak, y.motivasyon], exists (select 1 from public.yoklama_karari k where k.yoklama_id = y.id)
  from public.yoklama y where y.ogrenci_id = gizli.ben_ogrenci() and y.hafta_basi = date_trunc('week', gizli.bugun())::date
$$;

-- Koçun listesi: karar bekleyenler ve bugün karar verdikleri. Yanıtlar burada gelmez.
create function public.yoklama_bekleyen()
returns table (id uuid, ogrenci_id uuid, hafta_basi date, gonderildi_at timestamptz, degisti boolean, karar text)
language sql stable security definer set search_path = ''
as $$
  select y.id, y.ogrenci_id, y.hafta_basi, y.gonderildi_at, y.degisti, k.karar
  from public.yoklama y left join public.yoklama_karari k on k.yoklama_id = y.id
  where y.ogrenci_id in (select gizli.ogrencilerim()) and gizli.riza_var(y.ogrenci_id, 'yoklama')
    and (k.yoklama_id is null or (k.karar_at at time zone 'Europe/Istanbul')::date = gizli.bugun())
$$;

-- Önce bakış kaydedilir, sonra yanıt döner. Yönetici ve veli okuyamaz.
create function public.yoklama_oku(p_yoklamalar uuid[])
returns table (id uuid, gonderildi_at timestamptz, yanit int[], onceki int[])
language plpgsql security definer set search_path = ''
as $$
begin
  -- İzin geri alındıysa eski yanıtlar da okunamaz.
  perform gizli.yetki(cardinality(p_yoklamalar) > 0 and not exists (
    select 1 from unnest(p_yoklamalar) x left join public.yoklama y on y.id = x
    where y.id is null or y.ogrenci_id not in (select gizli.ogrencilerim()) or not gizli.riza_var(y.ogrenci_id, 'yoklama')
  ));
  insert into public.yoklama_goruntuleme (yoklama_id, goren_id) select distinct x, auth.uid() from unnest(p_yoklamalar) x;
  return query
    select y.id, y.gonderildi_at, array[y.uyku, y.stres, y.odak, y.motivasyon], array[o.uyku, o.stres, o.odak, o.motivasyon]
    from public.yoklama y left join public.yoklama o on o.ogrenci_id = y.ogrenci_id and o.hafta_basi = y.hafta_basi - 7
    where y.id = any (p_yoklamalar);
end $$;

-- p_gonderildi: koçun baktığı yanıtın saati. Öğrenci o arada değiştirdiyse eski yanıta karar verilmiş olmaz.
create function public.yoklama_karar_ver(p_yoklama uuid, p_karar text, p_gonderildi timestamptz default null) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  y public.yoklama;
begin
  select * into y from public.yoklama where id = p_yoklama for update;
  perform gizli.yetki(y.ogrenci_id in (select gizli.ogrencilerim()));
  if y.gonderildi_at <> p_gonderildi then raise exception 'Öğrenci yanıtını değiştirdi, yeniden oku'; end if;
  insert into public.yoklama_karari (yoklama_id, karar) values (p_yoklama, p_karar)
  on conflict (yoklama_id) do update set karar = excluded.karar, karar_at = now();
end $$;

revoke execute on function public.yoklama_yaz(int, int, int, int), public.yoklamam(), public.yoklama_bekleyen(),
  public.yoklama_oku(uuid[]), public.yoklama_karar_ver(uuid, text, timestamptz) from public, anon;
grant execute on function public.yoklama_yaz(int, int, int, int), public.yoklamam(), public.yoklama_bekleyen(),
  public.yoklama_oku(uuid[]), public.yoklama_karar_ver(uuid, text, timestamptz) to authenticated, service_role;

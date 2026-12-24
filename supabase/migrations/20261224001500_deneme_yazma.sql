-- Öğrencinin elle girdiği deneme ve konuları, işlenmiş konular, özette "yarım, kalanı devredildi".

insert into public.ayar (anahtar, deger) values
  -- Bundan küçük net farkı "arttı" ya da "azaldı" sayılmaz.
  ('egilim_esigi', '{"LGS": 6, "YKS": 6}');

-- "Yalnız sözel" ve "Yalnız sayısal" denemeler için. Boşsa sayısal sayılır.
alter table public.sinav_sablonu_ders add column bolum text check (bolum in ('sozel', 'sayisal'));
-- AYT'de dersi hangi alan çözer. Boşsa herkes çözer.
alter table public.sinav_sablonu_ders add column alanlar text[] check (alanlar <@ '{sayisal,esit_agirlik,sozel}');

alter table public.deneme
  add column kapsam text not null default 'tam' check (kapsam in ('tam', 'sozel', 'sayisal', 'tek'));

-- Programa öğrencinin eklediği konu, denemede yanlış çıkmış sayılmaz.
alter table public.deneme_eksigi add column isaretli boolean not null default true;
-- Veli yalnız programa giren konuları görür, yanlış çıkanların tümünü görmez.
drop policy oku on public.deneme_eksigi;
create policy oku on public.deneme_eksigi for select to authenticated using (
  deneme_id in (select gizli.sayisini_gordugum())
  and (programa or ogrenci_id = (select gizli.ben_ogrenci()) or ogrenci_id in (select gizli.yonettigim()))
);

-- Konu adımında öğrencinin yazdıkları. Veliye kapalıdır.
create table public.deneme_secimi (
  deneme_id uuid primary key,
  ogrenci_id uuid not null,
  -- "Konusunu bilmiyorum" denen dersler, koç bakar.
  bilinmeyen uuid[] not null default '{}',
  -- Seçerken sitenin önerdiği konular: öğrencinin elle seçtiği bundan ayırt edilir.
  oneri uuid[],
  -- Boşsa programa girecek konular daha seçilmedi.
  secildi_at timestamptz,
  foreign key (deneme_id, ogrenci_id) references public.deneme (id, ogrenci_id) on delete cascade
);
alter table public.deneme_secimi enable row level security;
revoke all on public.deneme_secimi from anon, authenticated;
grant all on public.deneme_secimi to service_role;
grant select on public.deneme_secimi to authenticated;
create policy oku on public.deneme_secimi for select to authenticated
  using (ogrenci_id = (select gizli.ben_ogrenci()) or ogrenci_id in (select gizli.yonettigim()));

-- İşlenmesi bitmiş konular. Takvimde geçen haftalarda duranlar ayrıca yazılmaz.
create table public.islenen_konu (
  ogrenci_id uuid not null references public.ogrenci (id) on delete cascade,
  konu_id uuid not null references public.konu (id),
  an timestamptz not null default now(),
  primary key (ogrenci_id, konu_id)
);
create index on public.islenen_konu (konu_id);
alter table public.islenen_konu enable row level security;
revoke all on public.islenen_konu from anon, authenticated;
grant all on public.islenen_konu to service_role;
grant select, insert (ogrenci_id, konu_id), delete on public.islenen_konu to authenticated;
create policy oku on public.islenen_konu for select to authenticated
  using (ogrenci_id = (select gizli.ben_ogrenci()) or ogrenci_id in (select gizli.yonettigim()));
create policy ekle on public.islenen_konu for insert to authenticated with check (
  (ogrenci_id = (select gizli.ben_ogrenci()) or ogrenci_id in (select gizli.yonettigim()))
  and konu_id in (select id from public.konu where onay_at is not null)
);
create policy sil on public.islenen_konu for delete to authenticated using (ogrenci_id in (select gizli.yonettigim()));

-- ---------------------------------------------------------------- deneme

-- Öğrenci denemeyi girer ya da düzeltir. Numarayı telefon verir: aynı iş ikinci kez gelirse yeni kayıt açılmaz.
-- p_dersler: [{ders_id, yanlis, bos}]. Listede olmayan ders çözülmemiştir. Doğru sayısı şablondan bulunur.
create function public.deneme_yaz(p_id uuid, p_sablon uuid, p_yayin text, p_ad text, p_tarih date, p_kapsam text, p_dersler jsonb)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_ben uuid := gizli.ben_ogrenci();
  v_sablon uuid;
  x record;
begin
  perform gizli.yetki(v_ben is not null);
  if p_tarih is null or p_tarih > gizli.bugun() or p_tarih < date '2024-01-01' then
    raise exception 'Deneme tarihi geçersiz';
  end if;
  if coalesce(length(p_ad), 0) not between 1 and 120 or coalesce(length(p_yayin), 0) not between 1 and 120 then
    raise exception 'Yayın ve deneme adını yaz';
  end if;
  if p_kapsam is null or p_kapsam not in ('tam', 'sozel', 'sayisal', 'tek') then
    raise exception 'Denemenin türü tanınmadı';
  end if;

  -- Aynı iş iki sekmeden aynı anda gelebilir.
  perform 1 from public.ogrenci where id = v_ben for update;
  select sablon_id into v_sablon from public.deneme where id = p_id;
  if v_sablon is not null then
    perform gizli.yetki(p_id in (select gizli.duzeltebildigim()));
  else
    select s.id into v_sablon from public.sinav_sablonu s
    join public.ogrenci o on o.id = v_ben and o.sinav = s.sinav where s.id = p_sablon and s.yayinda;
    if v_sablon is null then
      raise exception 'Bu sınav şu an kullanılmıyor';
    end if;
  end if;

  if jsonb_array_length(p_dersler) = 0 then
    raise exception 'En az bir ders gir';
  end if;
  for x in
    select y.*, sd.soru_sayisi from jsonb_to_recordset(p_dersler) as y (ders_id uuid, yanlis int, bos int)
    left join public.sinav_sablonu_ders sd on sd.sablon_id = v_sablon and sd.ders_id = y.ders_id
  loop
    if x.soru_sayisi is null then
      raise exception 'Bu ders bu sınavda yok';
    end if;
    if x.yanlis is null or x.bos is null or x.yanlis < 0 or x.bos < 0 or x.yanlis + x.bos > x.soru_sayisi then
      raise exception 'Bu derste % soru var', x.soru_sayisi;
    end if;
  end loop;

  insert into public.deneme (id, ogrenci_id, sablon_id, ad, tarih, yayin, kapsam)
  values (p_id, v_ben, v_sablon, p_ad, p_tarih, p_yayin, p_kapsam)
  on conflict (id) do update set ad = excluded.ad, tarih = excluded.tarih, yayin = excluded.yayin, kapsam = excluded.kapsam;

  delete from public.deneme_ders d where d.deneme_id = p_id
    and d.ders_id not in (select y.ders_id from jsonb_to_recordset(p_dersler) as y (ders_id uuid));
  insert into public.deneme_ders (deneme_id, ogrenci_id, ders_id, dogru, yanlis, bos)
  select p_id, v_ben, y.ders_id, sd.soru_sayisi - y.yanlis - y.bos, y.yanlis, y.bos
  from jsonb_to_recordset(p_dersler) as y (ders_id uuid, yanlis int, bos int)
  join public.sinav_sablonu_ders sd on sd.sablon_id = v_sablon and sd.ders_id = y.ders_id
  on conflict (deneme_id, ders_id) do update set dogru = excluded.dogru, yanlis = excluded.yanlis, bos = excluded.bos;

  -- Çözülmeyen dersin konusu kalmaz. Hiç yanlışı ve boşu yoksa seçecek konu da yoktur.
  delete from public.deneme_eksigi e using public.konu k
  where e.deneme_id = p_id and k.id = e.konu_id
    and not exists (select 1 from public.deneme_ders d where d.deneme_id = p_id and d.ders_id = k.ders_id);
  if not exists (select 1 from public.deneme_ders where deneme_id = p_id and yanlis + bos > 0) then
    perform public.deneme_konu_sec(p_id, '{}');
  end if;
end $$;

-- Aynı kural; öğrencinin eklediği konu "yanlış çıktı" diye yazılmaz, seçimin yapıldığı saklanır.
create or replace function public.deneme_konu_sec(p_deneme uuid, p_konular uuid[]) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_ogrenci uuid := (select d.ogrenci_id from public.deneme d where d.id = p_deneme and d.silindi_at is null and d.itiraz_at is null);
begin
  perform gizli.yetki(p_deneme in (select gizli.duzeltebildigim()) or v_ogrenci in (select gizli.yonettigim()));
  if (select count(distinct x) from unnest(p_konular) x) > 3 or exists (
    select 1 from public.konu where id = any (p_konular) group by ders_id having count(*) > 2
  ) then
    raise exception 'En çok 3 konu, bir dersten en çok 2';
  end if;
  if exists (
    select 1 from unnest(p_konular) x
    left join public.konu k on k.id = x and k.onay_at is not null
    left join public.deneme_ders dd on dd.ders_id = k.ders_id and dd.deneme_id = p_deneme
    where dd.deneme_id is null
  ) then
    raise exception 'Konu bu denemenin derslerinden değil';
  end if;
  update public.deneme_eksigi set programa = false where deneme_id = p_deneme and programa;
  insert into public.deneme_eksigi (deneme_id, ogrenci_id, konu_id, programa, isaretli)
  select distinct p_deneme, v_ogrenci, x, true, false from unnest(p_konular) x
  on conflict (deneme_id, konu_id) do update set programa = true;
  delete from public.deneme_eksigi where deneme_id = p_deneme and not programa and not isaretli;
  insert into public.deneme_secimi (deneme_id, ogrenci_id, secildi_at) values (p_deneme, v_ogrenci, now())
  on conflict (deneme_id) do update set secildi_at = excluded.secildi_at;
end $$;

-- Yanlış çıkan konular ve istenirse programa girecekler birlikte yazılır.
create function public.deneme_konulari(
  p_deneme uuid, p_isaret uuid[], p_bilinmeyen uuid[], p_oneri uuid[] default null, p_secili uuid[] default null
) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_ben uuid := gizli.ben_ogrenci();
begin
  perform gizli.yetki(p_deneme in (select gizli.duzeltebildigim()));
  if exists (
    select 1 from unnest(p_isaret) x
    left join public.konu k on k.id = x and k.onay_at is not null
    left join public.deneme_ders dd on dd.ders_id = k.ders_id and dd.deneme_id = p_deneme
    where dd.deneme_id is null
  ) or exists (
    select 1 from unnest(p_bilinmeyen) x where x is null or x not in (select ders_id from public.deneme_ders where deneme_id = p_deneme)
  ) then
    raise exception 'Konu bu denemenin derslerinden değil';
  end if;
  update public.deneme_eksigi set isaretli = coalesce(konu_id = any (p_isaret), false) where deneme_id = p_deneme;
  insert into public.deneme_eksigi (deneme_id, ogrenci_id, konu_id)
  select distinct p_deneme, v_ben, x from unnest(p_isaret) x on conflict (deneme_id, konu_id) do nothing;
  delete from public.deneme_eksigi where deneme_id = p_deneme and not programa and not isaretli;
  insert into public.deneme_secimi (deneme_id, ogrenci_id, bilinmeyen) values (p_deneme, v_ben, p_bilinmeyen)
  on conflict (deneme_id) do update set bilinmeyen = excluded.bilinmeyen;
  if p_secili is not null then
    perform public.deneme_konu_sec(p_deneme, p_secili);
    update public.deneme_secimi set oneri = p_oneri where deneme_id = p_deneme;
  end if;
  perform public.karneye_bak(p_deneme);
end $$;

-- ---------------------------------------------------------------- veli özeti

-- Yeni sütun: yarım kalan işlerden kaçının kalanı sonraki haftaya geçti. "yarim" içinde de sayılır.
drop function public.veli_haftalik_ozet(uuid, date);
create function public.veli_haftalik_ozet(p_ogrenci uuid, p_hafta date)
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
  ), g as (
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
    from p join public.gorev x on x.program_id = p.id
    left join public.gorev_isareti i on i.gorev_id = x.id
    cross join lateral (select exists (select 1 from public.gorev y where y.onceki_id = x.id and y.silindi_at is null) as gecti) y
    where (x.silindi_at is null or (x.silindi_at at time zone 'Europe/Istanbul')::date > x.gun)
      and not exists (
        select 1 from public.gorev y where y.onceki_id = x.id and y.program_id = x.program_id and y.silindi_at is null
      )
  ), s as (
    select count(*)::int as hepsi, coalesce(jsonb_object_agg(durum, n) filter (where durum is not null), '{}') as say,
      (count(*) filter (where yarim_gecti))::int as yarim_gecen
    from (select durum, yarim_gecti, count(*) over (partition by durum) as n from g) x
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

revoke execute on function
  public.deneme_yaz(uuid, uuid, text, text, date, text, jsonb), public.deneme_konulari(uuid, uuid[], uuid[], uuid[], uuid[]),
  public.veli_haftalik_ozet(uuid, date)
from public, anon;
grant execute on function
  public.deneme_yaz(uuid, uuid, text, text, date, text, jsonb), public.deneme_konulari(uuid, uuid[], uuid[], uuid[], uuid[]),
  public.veli_haftalik_ozet(uuid, date)
to authenticated, service_role;

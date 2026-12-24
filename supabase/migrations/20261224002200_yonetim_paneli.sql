-- Yönetim paneli: hesaplar, paketler ve fiyatlar, bilgi istekleri, konu onayı, sınav kuralları.
--
-- Panel tek okuma (yonetim_oku) ve tek yazma (yonetim_yap) ile çalışır. Yazma her işi kayda geçirir.
-- Yetki veren ve kalıcı silen iş her seferinde, girişi ya da fiyatı değiştiren iş 10 dakikada bir ikinci adım kodu ister.
-- Ziyaretçi veritabanına ulaşmaz: paketleri, bilgi formunu ve öğretmen onayını "giris" işlevi getirir.

-- ---------------------------------------------------------------- tablolar

create table gizli.personel (
  hesap_id uuid primary key references public.hesap (id) on delete cascade,
  brans text not null default '' check (length(brans) <= 60)
);

-- Kapanan ya da günü gelince kapanacak hesap. Kapanma satırını kural kendisi yazar.
create table gizli.hesap_kapanisi (
  hesap_id uuid primary key references public.hesap (id) on delete cascade,
  kapandi date,
  kapanacak date,
  neden text,
  -- Kapanmadan önceki durum: yeniden açılınca buna döner.
  once text,
  -- iptal: hiç kullanılmadan geri çekilen davet. silinecek: kalıcı silinmesi istendi. İkisi de panelde görünmez.
  gizle text check (gizle in ('iptal', 'silinecek'))
);

-- Veliye yazılan yenileme fiyatı. Süresi dolana dek yükselmez.
create table gizli.kayit_teklifi (
  ogrenci_id uuid primary key references public.ogrenci (id) on delete cascade,
  teklif jsonb not null
);

create table gizli.bilgi_istegi (
  id uuid primary key default gen_random_uuid(),
  ad text not null check (length(ad) between 2 and 60),
  kim text not null check (kim in ('Veli', 'Öğrenci')),
  sinif text not null,
  tel text,
  eposta text check (length(eposta) <= 120),
  tanitim boolean not null default false,
  geldi date not null default gizli.bugun(),
  durum text not null default 'Yeni' check (durum in ('Yeni', 'Dönüldü', 'Kapandı')),
  teklif jsonb,
  sil_kodu uuid not null default gen_random_uuid() unique,
  check (tel is not null or eposta is not null)
);

create table gizli.unite_gonderi (
  konu_id uuid primary key references public.konu (id) on delete cascade,
  kim text not null check (length(kim) between 3 and 60),
  gun date not null default gizli.bugun(),
  link uuid not null default gen_random_uuid() unique
);

alter table public.konu
  add column fark text check (fark in ('Aynı', 'Kısmen', 'Yeni')),
  add column fark_notu text check (length(fark_notu) <= 600),
  -- Öğretmen ayırdı: öğrenciye kapalı.
  add column ayri text check (ayri in ('Bilgi yanlış', 'Sınıfa uygun değil', 'Kaynak eksik')),
  add column yeniden date;

-- Kuralı değişen sınavın eski denemeleri eski sürümde kalır. Sürümleri birbirine kok bağlar.
alter table public.sinav_sablonu
  add column kok uuid,
  add column surum int not null default 1,
  add column gecerli boolean not null default true,
  -- gecici: kılavuz çıkana dek önceki yılın kuralı.
  add column durum text not null default 'gecici' check (durum in ('gecici', 'kesin')),
  add column kaynak text check (length(kaynak) <= 600),
  add column sureler jsonb not null default '[]';
update public.sinav_sablonu set kok = id;
create function gizli.sablon_koku() returns trigger
language plpgsql set search_path = ''
as $$
begin
  new.kok := coalesce(new.kok, new.id);
  return new;
end $$;
create trigger kok before insert on public.sinav_sablonu for each row execute function gizli.sablon_koku();
alter table public.sinav_sablonu alter column kok set not null, add unique (kok, surum);

-- Yayında olmayan paketin alanları taslakta durur. Yayındakinin taslağı, yayınlanmamış değişikliğidir.
alter table public.paket
  add column iade text not null default '',
  add column yayin boolean not null default false,
  add column taslak jsonb,
  add column atildi date;
update public.paket set yayin = gorunurluk <> 'kapali';
alter table public.kayit_paketi
  -- Paket silinse de öğrencinin kilitli kaydı durur.
  alter column paket_id drop not null,
  drop constraint kayit_paketi_paket_id_fkey,
  add constraint kayit_paketi_paket_id_fkey foreign key (paket_id) references public.paket (id) on delete set null,
  add column ad text not null default '',
  add column bitis date,
  add column iade text not null default '';

-- Kim, ne zaman, ne yaptı: panelde okunan satır. Ad yazılmaz, kayit_id hesabın kimliğidir.
alter table public.islem_kaydi
  add column tur text check (tur in ('Hesap', 'Fiyat', 'Konu', 'Şablon', 'Ayar')),
  add column yazi text,
  -- Hesabı olmayan branş öğretmeni.
  add column yapan_ad text;

-- Fiyat ve kayıt yalnız paneldeki işlerle yazılır; yoksa kod sorulmadan değişebilirdi.
drop policy yonet on public.paket;
create policy oku on public.paket for select to authenticated using ((select gizli.yonetici_mi()));
revoke insert, update, delete on public.paket from authenticated;
drop policy ekle on public.paket_fiyati;
revoke insert (paket_id, tutar_kurus, gecerli_at) on public.paket_fiyati from authenticated;
drop policy ekle on public.kayit_paketi;
revoke insert on public.kayit_paketi from authenticated;
drop function public.acik_paketler();
drop function public.baglantili_paket(uuid);
delete from public.ayar where anahtar = 'fiyat_listesi_acik';

-- ---------------------------------------------------------------- ikinci adım kodunun tazeliği

create table gizli.kullanilan_kod (
  hesap_id uuid primary key references public.hesap (id) on delete cascade,
  an timestamptz not null
);

create function gizli.kod_ani() returns timestamptz
language sql stable set search_path = ''
as $$
  select to_timestamp(max((a ->> 'timestamp')::bigint))
  from jsonb_array_elements(
    case when jsonb_typeof(auth.jwt() -> 'amr') = 'array' then auth.jwt() -> 'amr' else '[]'::jsonb end
  ) a
  where a ->> 'method' = 'totp'
$$;

-- p_ne: her = yalnız bu iş için girilmiş kod, on = son 10 dakikada girilmiş kod.
create function gizli.kod_taze(p_ne text) returns boolean
language plpgsql set search_path = ''
as $$
declare
  v_an timestamptz := gizli.kod_ani();
begin
  if p_ne = 'on' then
    return coalesce(v_an > now() - interval '10 minutes', false);
  end if;
  if coalesce(v_an <= now() - interval '2 minutes', true) then
    return false;
  end if;
  insert into gizli.kullanilan_kod as k (hesap_id, an) values (auth.uid(), v_an)
  on conflict (hesap_id) do update set an = excluded.an where k.an < excluded.an;
  return found;
end $$;

-- ---------------------------------------------------------------- "Geri al"

-- Yöneticinin son işinin değiştirdiği satırlar. Araya başka değişiklik girdiyse geri alınmaz.
create table gizli.geri_is (
  yapan_id uuid primary key references public.hesap (id) on delete cascade,
  an timestamptz not null default now(),
  tur text not null,
  yazi text not null,
  hesap_id uuid
);
create table gizli.geri_satiri (
  sira bigint generated always as identity primary key,
  yapan_id uuid not null references gizli.geri_is (yapan_id) on delete cascade,
  tablo text not null,
  eski jsonb,
  yeni jsonb
);

create function gizli.geri_yaz() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if coalesce(current_setting('yonetim.yapan', true), '') <> '' then
    insert into gizli.geri_satiri (yapan_id, tablo, eski, yeni)
    values (current_setting('yonetim.yapan')::uuid, format('%I.%I', tg_table_schema, tg_table_name),
      case when tg_op <> 'INSERT' then to_jsonb(old) end, case when tg_op <> 'DELETE' then to_jsonb(new) end);
  end if;
  return null;
end $$;
do $$
declare t text;
begin
  foreach t in array array['public.hesap', 'public.ogrenci', 'public.konu', 'public.konu_esleme', 'public.sinav_sablonu', 'public.sinav_sablonu_ders',
    'public.paket', 'public.paket_fiyati', 'public.kayit_paketi', 'gizli.hesap_kapanisi', 'gizli.kayit_teklifi', 'gizli.bilgi_istegi', 'gizli.unite_gonderi'] loop
    execute format('create trigger geri after insert or update or delete on %s for each row execute function gizli.geri_yaz()', t);
  end loop;
end $$;

create function gizli.geri_al(p_yapan uuid) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  r record;
  n int;
  v_sutunlar text;
begin
  perform set_config('yonetim.geri_aliniyor', 'evet', true);
  for r in select * from gizli.geri_satiri where yapan_id = p_yapan order by sira desc loop
    if r.yeni is null then
      execute format('insert into %s select * from jsonb_populate_record(null::%1$s, $1)', r.tablo) using r.eski;
      n := 1;
    elsif r.eski is null then
      execute format('delete from %s t where to_jsonb(t) = $1', r.tablo) using r.yeni;
      get diagnostics n = row_count;
    else
      select string_agg(quote_ident(attname), ', ') into v_sutunlar from pg_attribute
      where attrelid = r.tablo::regclass and attnum > 0 and not attisdropped;
      execute format('update %s t set (%s) = (select %2$s from jsonb_populate_record(null::%1$s, $1)) where to_jsonb(t) = $2', r.tablo, v_sutunlar) using r.eski, r.yeni;
      get diagnostics n = row_count;
    end if;
    if n <> 1 then
      raise exception 'Artık geri alınamıyor.';
    end if;
  end loop;
  perform set_config('yonetim.geri_aliniyor', '', true);
end $$;

-- ---------------------------------------------------------------- hesabın kapanması

create function gizli.kapanis_kurali() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if coalesce(current_setting('yonetim.geri_aliniyor', true), '') <> '' then
    return null;
  end if;
  if new.durum = 'pasif' then
    insert into gizli.hesap_kapanisi as k (hesap_id, kapandi, once) values (new.id, gizli.bugun(), old.durum)
    on conflict (hesap_id) do update set kapandi = excluded.kapandi, once = excluded.once, kapanacak = null;
  else
    delete from gizli.hesap_kapanisi where hesap_id = new.id;
  end if;
  return null;
end $$;
create trigger kapanis after update of durum on public.hesap for each row
  when (old.durum <> new.durum and 'pasif' in (old.durum, new.durum)) execute function gizli.kapanis_kurali();

-- Oturumlar ve bağlantılar da kapanır. Öğrenciyle birlikte, başka açık öğrencisi kalmayan velisi de kapanır.
create function gizli.hesabi_kapat(p_hesap uuid, p_neden text default null, p_gizle text default null) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_id uuid;
begin
  for v_id in
    select p_hesap
    union all
    select vo.veli_id from public.veli_ogrenci vo where vo.ogrenci_id = p_hesap and vo.koptu_at is null
      and not exists (select 1 from public.veli_ogrenci x join public.hesap h on h.id = x.ogrenci_id
        where x.veli_id = vo.veli_id and x.ogrenci_id <> p_hesap and x.koptu_at is null and h.durum <> 'pasif')
  loop
    update public.hesap set durum = 'pasif' where id = v_id and durum <> 'pasif';
    update gizli.hesap_kapanisi set neden = p_neden, gizle = p_gizle where hesap_id = v_id;
    perform gizli.oturumlari_kapat(v_id, date_trunc('second', now()) + interval '1 second');
    update sunucu.davet set kapandi_at = now() where hesap_id = v_id and kullanildi_at is null and kapandi_at is null;
  end loop;
end $$;

-- ---------------------------------------------------------------- küçük yardımcılar

create function gizli.paket_fiyati_bugun(p_paket uuid) returns bigint
language sql stable set search_path = ''
as $$
  select tutar_kurus from public.paket_fiyati where paket_id = p_paket and gecerli_at <= now()
  order by gecerli_at desc, eklendi_at desc limit 1
$$;

create function gizli.paket_ileri(p_paket uuid) returns public.paket_fiyati
language sql stable set search_path = ''
as $$
  select * from public.paket_fiyati where paket_id = p_paket and gecerli_at > now() order by gecerli_at, eklendi_at desc limit 1
$$;

-- Süresi dolmamış yazılı fiyat.
create function gizli.gecerli_teklif(p_teklif jsonb, p_paket uuid) returns bigint
language sql stable set search_path = ''
as $$ select (p_teklif ->> 'fiyat')::bigint * 100 where p_teklif ->> 'paket' = p_paket::text and (p_teklif ->> 'son')::date >= gizli.bugun() $$;

create function gizli.yayindaki_paket(p_paket text) returns public.paket
language plpgsql stable set search_path = ''
as $$
declare k public.paket;
begin
  select * into k from public.paket where id::text = p_paket and yayin and atildi is null;
  if not found then
    raise exception 'Önce paketi seç.';
  end if;
  return k;
end $$;

-- Kaydın fiyatı ve koşulu kayıt gününde kilitlenir. Süren kayıt varsa onun bitişinden başlar.
create function gizli.kayit_ac(p_ogrenci uuid, p_paket text, p_teklif jsonb) returns date
language plpgsql set search_path = ''
as $$
declare
  k public.paket := gizli.yayindaki_paket(p_paket);
  v_bas date := (select greatest(max(bitis), gizli.bugun()) from public.kayit_paketi where ogrenci_id = p_ogrenci);
begin
  v_bas := coalesce(v_bas, gizli.bugun());
  insert into public.kayit_paketi (ogrenci_id, paket_id, tutar_kurus, basladi, ad, bitis, iade)
  values (p_ogrenci, k.id, coalesce(gizli.gecerli_teklif(p_teklif, k.id), gizli.paket_fiyati_bugun(k.id)), v_bas, k.ad,
    (v_bas + make_interval(months => k.sure_ay))::date, k.iade);
  return (v_bas + make_interval(months => k.sure_ay))::date;
end $$;

create function gizli.telefon(p text) returns text
language sql immutable set search_path = ''
as $$ select '+9' || p where p ~ '^05[0-9]{9}$' $$;

create function gizli.sinif_yaz(p_sinif text, p_sube text) returns text
language sql immutable set search_path = ''
as $$ select case when p_sinif = 'mezun' then 'Mezun' when p_sube is not null then p_sinif || '/' || p_sube else p_sinif || '. sınıf' end $$;

-- ---------------------------------------------------------------- okuma

create function gizli.kayit_json(k public.kayit_paketi) returns jsonb
language sql stable set search_path = ''
as $$ select jsonb_build_object('paket', coalesce(k.paket_id::text, ''), 'ad', k.ad, 'ucret', k.tutar_kurus / 100, 'bas', k.basladi, 'bit', k.bitis, 'iade', k.iade) $$;

create function gizli.yonetim_hesaplari() returns jsonb
language sql stable security definer set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
    'id', h.id, 'tur', h.rol, 'ad', btrim(h.ad || ' ' || h.soyad), 'kul', g.kullanici_adi,
    'tel', substr(i.telefon, 3),
    'eskiTel', case when i.degisti_at > now() - interval '30 days' then substr(i.onceki_telefon, 3) end,
    'ayniTel', (select min(btrim(y.ad || ' ' || y.soyad)) from public.iletisim x join public.hesap y on y.id = x.hesap_id
      where x.telefon = i.telefon and x.hesap_id <> h.id),
    'telDogru', case when i.dogrulandi_at is not null then true end,
    'brans', case when h.rol in ('koc', 'yonetici') then coalesce(p.brans, '') end,
    'koc', case when h.rol = 'koc' and h.durum <> 'pasif' then true end,
    'girisBekler', case when h.rol in ('koc', 'yonetici') and gi.hesap_id is not null then true end,
    'girisIstegi', case when h.rol in ('ogrenci', 'veli') then floor(extract(epoch from now() - gi.ilk_at) / 3600)::int end,
    'sinif', gizli.sinif_yaz(o.sinif, o.sube),
    -- Koçu ayrılmış öğrenciye yenisi seçilene dek yönetici bakar.
    'kocu', case when h.rol = 'ogrenci' then case when kh.durum = 'pasif' then auth.uid() else o.koc_id end end,
    'gecici', case when h.rol = 'ogrenci' and kh.durum = 'pasif' then true end,
    'kayit', (select gizli.kayit_json(x) from public.kayit_paketi x where x.ogrenci_id = h.id and x.basladi <= gizli.bugun() and x.bitis is not null order by x.basladi desc, x.bitis desc limit 1),
    'sonraki', (select gizli.kayit_json(x) from public.kayit_paketi x where x.ogrenci_id = h.id and x.basladi > gizli.bugun() order by x.basladi desc limit 1),
    'teklif', t.teklif,
    'girisKodu', (select case when d.kod_ozeti is null then 'bekliyor' else 'verildi' end from sunucu.davet d
      where d.hesap_id = h.id and sunucu.kod_ister(d) and sunucu.davet_durumu(d) = 'gecerli' order by d.bitis desc limit 1),
    'ogr', v.cocuklar -> 0, 'ogrler', case when jsonb_array_length(v.cocuklar) > 1 then v.cocuklar end,
    'arama', case when h.rol = 'veli' then (select case a.tur when 'degistirmedi' then 'bildirim' when 'istemedi' then 'istemedim' else 'dogrula' end
      from public.arama_istegi a where a.hesap_id = h.id and a.sonuclandi_at is null order by array_position(array['degistirmedi', 'dogrula', 'istemedi'], a.tur) limit 1) end,
    'korundu', case when h.durum = 'bekliyor' and exists (select 1 from public.arama_istegi a where a.hesap_id = h.id and a.sonuc = 'korundu') then true end,
    'davet', case when h.durum = 'bekliyor' then true end,
    'kapali', case when h.durum = 'pasif' then coalesce(c.kapandi, gizli.bugun()) end,
    'kapanacak', case when h.durum <> 'pasif' then c.kapanacak end, 'neden', c.neden
  )) order by array_position(array['yonetici', 'koc', 'ogrenci', 'veli'], h.rol), h.ad, h.id), '[]')
  from public.hesap h
  left join public.giris_bilgisi g on g.hesap_id = h.id
  left join public.iletisim i on i.hesap_id = h.id
  left join gizli.personel p on p.hesap_id = h.id
  left join sunucu.giris_istegi gi on gi.hesap_id = h.id
  left join public.ogrenci o on o.id = h.id
  left join public.hesap kh on kh.id = o.koc_id
  left join gizli.kayit_teklifi t on t.ogrenci_id = h.id
  left join gizli.hesap_kapanisi c on c.hesap_id = h.id
  left join lateral (select jsonb_agg(vo.ogrenci_id order by vo.ogrenci_id) as cocuklar from public.veli_ogrenci vo where vo.veli_id = h.id and vo.koptu_at is null) v on true
  where c.gizle is null
$$;

create function gizli.paket_json(k public.paket) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_strip_nulls(jsonb_build_object(
    'id', k.id, 'yayin', k.yayin, 'ad', k.ad, 'ay', k.sure_ay, 'gorusme', k.gorusme_sayisi, 'icerik', array_to_string(k.dahil, E'\n'), 'iade', k.iade,
    'gor', case k.gorunurluk when 'acik' then 'herkes' else k.gorunurluk end,
    'link', case when k.gorunurluk = 'baglanti' then k.baglanti_kodu end,
    'fiyat', coalesce(f.tutar_kurus, 0) / 100,
    'beri', (f.gecerli_at at time zone 'Europe/Istanbul')::date,
    'ileri', case when i.id is not null then jsonb_build_object('fiyat', i.tutar_kurus / 100, 'tarih', (i.gecerli_at at time zone 'Europe/Istanbul')::date) end,
    'taslak', case when k.yayin then k.taslak end
  )) || case when k.yayin then '{}' else coalesce(k.taslak, '{}') end
  from (select 1) x
  left join lateral (select * from public.paket_fiyati y where y.paket_id = k.id and y.gecerli_at <= now() order by y.gecerli_at desc, y.eklendi_at desc limit 1) f on k.yayin
  left join lateral gizli.paket_ileri(k.id) i on k.yayin
$$;

create function gizli.unite_konulari(p_unite uuid) returns setof public.konu
language sql stable set search_path = ''
as $$
  select * from public.konu where ust_id = p_unite
  union all
  -- Alt konusu olmayan ünite tek konudur.
  select * from public.konu u where u.id = p_unite and not exists (select 1 from public.konu a where a.ust_id = p_unite)
$$;

create function gizli.unite_json(u public.konu) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_strip_nulls(jsonb_build_object(
    'id', u.id, 'ders', d.ad, 'ad', u.ad, 'kaynak', coalesce(u.kaynak, 'Kaynak yazılmadı'),
    'grup', case u.sinif when 'mezun' then 'Mezun' else u.sinif || '. sınıf' end || ' · '
      || case u.program when 'maarif' then 'Maarif Modeli' when '2018' then case d.sinav when 'LGS' then '2018 programı' else 'Önceki program' end end || ' · ' || d.sinav,
    'esleme', case when u.program = 'maarif' then true end,
    'konular', (select jsonb_agg(jsonb_build_object('ad', k.ad, 'fark', k.fark, 'not', k.fark_notu, 'ayri', k.ayri, 'yeniden', k.yeniden,
      'eski', (select min(e.ad) from public.konu_esleme x join public.konu e on e.id = x.eski_id where x.yeni_id = k.id)) order by k.sira, k.ad, k.id)
      from gizli.unite_konulari(u.id) k),
    'onay', case when u.onay_at is not null then jsonb_build_object('kim', u.onaylayan, 'gun', (u.onay_at at time zone 'Europe/Istanbul')::date) end,
    'gonder', (select jsonb_build_object('kim', g.kim, 'gun', g.gun, 'link', g.link) from gizli.unite_gonderi g where g.konu_id = u.id),
    'plan', coalesce((select jsonb_agg(distinct g.ogrenci_id) from public.gorev g
      where g.konu_id in (select u.id union select a.id from public.konu a where a.ust_id = u.id) and g.silindi_at is null and g.gun >= gizli.bugun()), '[]')
  )) from public.ders d where d.id = u.ders_id
$$;

create function gizli.kural_json(p_kok uuid) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_strip_nulls(jsonb_build_object(
    'id', p_kok, 'ad', s.ad, 'durum', case when s.yayinda then s.durum else 'taslak' end, 'kaynak', s.kaynak,
    'agirliksiz', case when s.sinav = 'YKS' and not exists (select 1 from public.sinav_sablonu_ders d where d.sablon_id = s.id and d.katsayi <> 1) then true end,
    'surumler', (select jsonb_agg(jsonb_build_object(
        'no', case when x.yayinda then x.surum else 0 end, 'oran', x.yanlis_goturen, 'sure', x.sureler,
        'dersler', coalesce((select jsonb_agg(jsonb_build_object('ad', d.ad, 'soru', sd.soru_sayisi, 'katsayi', case when x.sinav = 'LGS' or sd.katsayi <> 1 then sd.katsayi end) order by d.sira, d.ad)
          from public.sinav_sablonu_ders sd join public.ders d on d.id = sd.ders_id where sd.sablon_id = x.id), '[]'),
        'deneme', (select count(*) from public.deneme e where e.sablon_id = x.id and e.silindi_at is null)) order by x.surum)
      from public.sinav_sablonu x where x.kok = p_kok)
  )) from public.sinav_sablonu s where s.kok = p_kok order by s.surum desc limit 1
$$;

-- Koç izindeyken okunmamış yoklamaları listesinde gören yönetici. Hesabı kapandıysa yok sayılır.
insert into public.ayar (anahtar, deger) values ('kurum_sorumlusu', 'null');
create function gizli.kurum_sorumlusu() returns uuid
language sql stable security definer set search_path = ''
as $$
  select h.id from public.ayar a join public.hesap h on h.id::text = a.deger #>> '{}' and h.rol = 'yonetici' and h.durum = 'acik'
  where a.anahtar = 'kurum_sorumlusu'
$$;
-- Koçun izin ekranındaki ad.
create function public.kurum_sorumlusu() returns text
language sql stable security definer set search_path = ''
as $$ select btrim(h.ad || ' ' || h.soyad) from public.hesap h where h.id = gizli.kurum_sorumlusu() and gizli.personel_mi() $$;

create function public.yonetim_oku() returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
begin
  perform gizli.yetki(gizli.yonetici_mi());
  return jsonb_build_object(
    'tarih', gizli.bugun(), 'ben', auth.uid(),
    'tatiller', (select coalesce(jsonb_agg(t.gun order by t.gun), '[]') from public.tatil t where t.gun >= gizli.bugun() - 30),
    'tatilListesi', (select coalesce(jsonb_agg(jsonb_build_object('gun', t.gun, 'ad', t.ad) order by t.gun), '[]') from public.tatil t where t.gun >= gizli.bugun()),
    'sorumlu', gizli.kurum_sorumlusu(),
    -- Yalnız kimin beklediği. Yoklamanın yanıtını yönetici göremez.
    'izinliler', (select coalesce(jsonb_agg(jsonb_build_object('id', z.koc_id, 'bitis', z.bitis, 'bekleyen', (
        select coalesce(jsonb_agg(h.ad order by y.gonderildi_at), '[]') from public.yoklama y
        join public.ogrenci x on x.id = y.ogrenci_id and x.koc_id = z.koc_id join public.hesap h on h.id = x.id and h.durum = 'acik'
        left join public.yoklama_karari r on r.yoklama_id = y.id
        where y.gonderildi_at > now() - interval '7 days' and coalesce(r.karar, 'gorusulecek') = 'gorusulecek' and gizli.riza_var(x.id, 'yoklama'))) order by z.bitis, z.koc_id), '[]')
      from public.koc_izni z where gizli.bugun() between z.baslangic and z.bitis),
    'hesaplar', gizli.yonetim_hesaplari(),
    'paketler', (select coalesce(jsonb_agg(gizli.paket_json(k) order by k.sira, k.ad, k.id), '[]') from public.paket k where k.atildi is null),
    'cop', (select coalesce(jsonb_agg(jsonb_build_object('gun', k.atildi, 'paket', gizli.paket_json(k)) order by k.atildi desc, k.id), '[]') from public.paket k where k.atildi is not null),
    'istekler', (select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object('id', i.id, 'ad', i.ad, 'kim', i.kim, 'sinif', i.sinif, 'tel', i.tel, 'eposta', i.eposta,
      'geldi', i.geldi, 'durum', i.durum, 'tanitim', i.tanitim, 'teklif', i.teklif)) order by i.geldi, i.id), '[]') from gizli.bilgi_istegi i),
    'uniteler', (select coalesce(jsonb_agg(gizli.unite_json(u) order by d.sinav, u.program desc, u.sinif, d.sira, u.sira, u.id), '[]')
      from public.konu u join public.ders d on d.id = u.ders_id where u.ust_id is null),
    'kurallar', (select coalesce(jsonb_agg(gizli.kural_json(x.kok) order by x.yil desc, x.ad), '[]') from (select distinct on (kok) kok, yil, ad from public.sinav_sablonu order by kok, surum desc) x),
    -- Koçun gönderdiği bağlantılar da buradadır.
    'kayit', (select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
        'gun', (y.an at time zone 'Europe/Istanbul')::date, 'saat', to_char(y.an at time zone 'Europe/Istanbul', 'HH24.MI'),
        'kim', coalesce(y.yapan_ad, (select btrim(h.ad || ' ' || h.soyad) || case h.rol when 'yonetici' then ', yönetici' when 'koc' then ', koç' else '' end from public.hesap h where h.id = y.yapan_id), 'Silinmiş hesap'),
        'tur', coalesce(y.tur, 'Hesap'), 'yazi', coalesce(y.yazi, 'yeni giriş bağlantısı'), 'hesap', case when coalesce(y.tur, 'Hesap') <> 'Konu' then y.kayit_id end)) order by y.id desc), '[]')
      from (select * from public.islem_kaydi z where z.yazi is not null
        or (z.tablo = 'davet' and z.islem in ('ogrenci', 'veli', 'yenileme') and exists (select 1 from public.hesap h where h.id = z.yapan_id and h.rol = 'koc'))
        order by z.id desc limit 300) y)
  );
end $$;

-- ---------------------------------------------------------------- hesap açma

-- İşlevden, giriş hesabı açıldıktan sonra çağrılır. İsteyeni ve kodunu yonetim_yap denetlemiştir.
create function sunucu.yonetim_hesap_ac(p_yapan uuid, p_id uuid, p_veli uuid, p_hesap jsonb) returns text
language plpgsql set search_path = ''
as $$
declare
  v_tur text := p_hesap ->> 'tur';
  v_ad text[] := regexp_split_to_array(btrim(p_hesap ->> 'ad'), '\s+');
  v_veli text[] := regexp_split_to_array(btrim(coalesce(p_hesap ->> 'veliAd', '')), '\s+');
  v_sinif text := lower(p_hesap ->> 'sinif');
  v_lgs boolean := v_sinif in ('5', '6', '7', '8');
  v_yil int := extract(year from gizli.bugun())::int + case when extract(month from gizli.bugun()) >= 9 then 1 else 0 end;
  v_istek uuid := nullif(p_hesap ->> 'istek', '')::uuid;
  v_kul text;
begin
  if v_tur = 'ogrenci' then
    v_yil := v_yil + case when v_sinif = 'mezun' then 0 when v_lgs then 8 - v_sinif::int else 12 - v_sinif::int end;
    v_kul := sunucu.hesap_ac(p_yapan, p_id, 'ogrenci', gizli.adlar(v_ad), gizli.soyad(v_ad), jsonb_build_object(
      'koc_id', p_hesap ->> 'kocu', 'veli_onayi_gerekli', p_veli is not null, 'sinav', case when v_lgs then 'LGS' else 'YKS' end, 'sinav_yili', v_yil,
      'sinif', v_sinif, 'program', case when v_yil <= 2027 then '2018' else 'maarif' end, 'okul_durumu', case when v_sinif = 'mezun' then 'mezun' when p_hesap ->> 'okul' = 'acik_lise' and not v_lgs then 'acik_lise' else 'okul' end));
    if p_veli is not null then
      perform sunucu.hesap_ac(p_yapan, p_veli, 'veli', gizli.adlar(v_veli), gizli.soyad(v_veli), jsonb_build_object('ogrenci_id', p_id));
      -- Numarayı yönetici kendisi yazdı, kodu da o numarayı arayıp okuyacak.
      insert into public.iletisim (hesap_id, telefon, dogrulandi_at) values (p_veli, gizli.telefon(p_hesap ->> 'veliTel'), now());
    end if;
    if coalesce(p_hesap ->> 'paket', '') <> '' then
      perform gizli.kayit_ac(p_id, p_hesap ->> 'paket', (select teklif from gizli.bilgi_istegi where id = v_istek));
    end if;
  else
    v_kul := sunucu.hesap_ac(p_yapan, p_id, v_tur, gizli.adlar(v_ad), gizli.soyad(v_ad), jsonb_build_object('ogrenci_id', p_hesap ->> 'ogr'));
    insert into public.iletisim (hesap_id, telefon, dogrulandi_at) values (p_id, gizli.telefon(p_hesap ->> 'tel'), now());
    if v_tur <> 'veli' then
      insert into gizli.personel (hesap_id, brans) values (p_id, left(btrim(p_hesap ->> 'brans'), 60));
    end if;
  end if;
  update gizli.bilgi_istegi set durum = 'Kapandı' where id = v_istek;
  insert into public.islem_kaydi (yapan_id, tablo, islem, kayit_id, tur, yazi) values (p_yapan, 'hesap', 'ac', p_id::text, 'Hesap',
    case v_tur when 'ogrenci' then 'öğrenci' when 'koc' then 'koç' when 'yonetici' then 'yönetici' else 'veli' end || ' hesabı açıldı');
  return v_kul;
end $$;
-- "Elif Naz Nalbant": son sözcük soyadıdır.
create function gizli.adlar(p text[]) returns text
language sql immutable set search_path = '' as $$ select case when cardinality(p) > 1 then array_to_string(p[:cardinality(p) - 1], ' ') else p[1] end $$;
create function gizli.soyad(p text[]) returns text
language sql immutable set search_path = '' as $$ select case when cardinality(p) > 1 then p[cardinality(p)] else '' end $$;

-- ---------------------------------------------------------------- yazma

-- Panelin bütün işleri. Dönen "hal": tamam, ya da taze kod gerekiyorsa kod.
create function public.yonetim_yap(p_is jsonb) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_tur text := p_is ->> 'tur';
  v_bugun date := gizli.bugun();
  v_kod text;
  v_ktur text := 'Hesap';
  v_yazi text;
  v_geri boolean := true;
  v_kayit text;
  s jsonb := '{}';
  h public.hesap;
  o public.ogrenci;
  k public.paket;
  i gizli.bilgi_istegi;
  u public.konu;
  sb public.sinav_sablonu;
  g gizli.geri_is;
  j jsonb;
  t text;
  n int;
  v_id uuid;
  v_gun date;
  v_fiyat bigint;
begin
  perform gizli.yetki(gizli.yonetici_mi());
  v_id := case when p_is ->> 'id' ~ '^[0-9a-f-]{36}$' then (p_is ->> 'id')::uuid end;

  if v_tur in ('dosyaAc', 'baglanti', 'ilkBaglanti', 'girisYenile', 'oturumKapat', 'davetIptal', 'kapatmaIptal', 'yenidenAc', 'kes', 'veliArama', 'ogrenciKodu', 'kocSec',
    'yenilemeYazildi', 'kayitYenile', 'kapat', 'ayir', 'veriSil', 'telYaz') then
    select * into h from public.hesap where id = v_id for update;
    if not found then
      raise exception 'Bu hesap artık yok.';
    end if;
    select * into o from public.ogrenci where id = v_id;
    v_kayit := v_id::text;
  elsif v_tur in ('taslakSil', 'ileriIptal', 'paketAt', 'copGeri', 'copSil', 'paketSira') or (v_tur in ('paketTaslak', 'paketYayinla') and v_id is not null) then
    select * into k from public.paket where id = v_id and (atildi is not null) = (v_tur in ('copGeri', 'copSil')) for update;
    if not found then
      raise exception 'Bu paket artık yok.';
    end if;
  elsif v_tur in ('istekDonuldu', 'istekKapat', 'istekSil', 'teklif') then
    select * into i from gizli.bilgi_istegi where id = v_id for update;
    if not found then
      raise exception 'Bu istek artık yok.';
    end if;
  elsif v_tur in ('uniteGonder', 'uniteVazgec', 'uniteKaldir', 'konuYeniden') then
    select * into u from public.konu where id = v_id and ust_id is null for update;
    if not found then
      raise exception 'Bu ünite artık yok.';
    end if;
  elsif v_tur in ('kuralKesinlestir', 'kuralDuzelt') then
    select * into sb from public.sinav_sablonu where kok = v_id and (v_tur = 'kuralKesinlestir' or (case when yayinda then surum else 0 end) = (p_is ->> 'surum')::int)
    order by surum desc limit 1 for update;
    if not found then
      raise exception 'Bu kural artık yok.';
    end if;
  end if;

  v_kod := case
    when v_tur in ('veriSil', 'copSil') then 'her'
    when v_tur = 'hesapAc' and p_is -> 'hesap' ->> 'tur' in ('koc', 'yonetici') then 'her'
    when v_tur = 'yenidenAc' and h.rol in ('koc', 'yonetici') then 'her'
    when v_tur = 'kes' and h.rol = 'yonetici' then 'her'
    when v_tur in ('girisYenile', 'paketYayinla') then 'on' end;

  -- Bundan sonra değişen her satır geri alma için saklanır.
  if v_tur <> 'geriAl' then
    delete from gizli.geri_is where yapan_id = auth.uid();
    insert into gizli.geri_is (yapan_id, tur, yazi) values (auth.uid(), '', '');
    perform set_config('yonetim.yapan', auth.uid()::text, true);
  end if;

  case v_tur
  -- ------------------------------ hesaplar
  when 'dosyaAc' then
    v_yazi := 'dosyası açıldı'; v_geri := false;
  when 'baglanti', 'ilkBaglanti', 'girisYenile' then
    if h.durum = 'pasif' then
      raise exception 'Hesap kapalı. Önce yeniden aç.';
    end if;
    if v_tur = 'girisYenile' and h.rol not in ('koc', 'yonetici') then
      raise exception 'Bu iş yalnız koç ve yönetici içindir.';
    end if;
    if v_kod is not null and not gizli.kod_taze(v_kod) then
      return jsonb_build_object('hal', 'kod', 'her', false);
    end if;
    select x.jeton into t from public.davet_uret(h.id) x;
    s := jsonb_build_object('link', 'davet/' || t);
    if h.rol in ('koc', 'yonetici') then
      -- Koçun bağlantısı daha çok şey açar, 1 saatte dolar.
      update sunucu.davet set bitis = now() + interval '1 hour' where ozet = sunucu.davet_ozeti(t);
    end if;
    if v_tur = 'girisYenile' then
      perform gizli.oturumlari_kapat(h.id, date_trunc('second', now()) + interval '1 second');
    elsif v_tur = 'ilkBaglanti' and h.rol = 'veli' and h.durum = 'bekliyor' then
      s := s || jsonb_build_object('kod', public.veli_kodu_ver(h.id));
    end if;
    v_yazi := case v_tur when 'girisYenile' then 'girişi yenilendi, eski oturumları kapandı' when 'baglanti' then 'yeni giriş bağlantısı' end; v_geri := false;
  when 'ogrenciKodu' then
    if h.rol = 'veli' then
      -- Yönetici az önce bu numarayı aradı.
      perform public.numara_dogrula(h.id, (select telefon from public.iletisim where hesap_id = h.id));
      s := jsonb_build_object('kod', public.veli_kodu_ver(h.id));
      v_yazi := 'numarası arandı, giriş kodu verildi';
    else
      s := jsonb_build_object('kod', public.ogrenci_kodu_ver(h.id, case p_is ->> 'nasil' when 'yuz' then 'yuz_yuze' when 'veli' then 'veli_telefonu' end));
      v_yazi := 'giriş kodu verildi, ' || case p_is ->> 'nasil' when 'veli' then 'velisinin numarasından' else 'yüz yüze' end;
    end if;
    v_geri := false;
  when 'telYaz' then
    t := gizli.telefon(p_is ->> 'tel');
    if t is null then
      raise exception 'Telefonunu 05 ile başlayan 11 rakamla yaz.';
    end if;
    insert into public.iletisim (hesap_id, telefon) values (h.id, t) on conflict (hesap_id) do update set telefon = excluded.telefon;
    v_yazi := 'telefon numarası değişti'; v_geri := false;
  when 'oturumKapat' then
    perform gizli.oturumlari_kapat(h.id, date_trunc('second', now()) + interval '1 second');
    v_yazi := 'oturumlar kapatıldı'; v_geri := false;
  when 'veliArama' then
    v_geri := false;
    select a.id, a.tur into v_id, t from public.arama_istegi a where a.hesap_id = h.id and a.sonuclandi_at is null
      and a.tur = any (case p_is ->> 'ne' when 'dogrula' then '{dogrula}' when 'kendisi' then '{degistirmedi}' when 'gordum' then '{istemedi}' else '{dogrula,degistirmedi,istemedi}' end::text[])
    order by array_position(array['degistirmedi', 'dogrula', 'istemedi'], a.tur) limit 1;
    if v_id is null then
      s := '{"arama": "duruyor"}';
    else
      case p_is ->> 'ne'
      when 'dogrula' then
        select x.yanlis into n from gizli.kisitli x where x.hesap_id = h.id;
        if public.arama_dogrula(v_id, p_is ->> 'sayi') then
          s := '{"arama": "dogrulandi"}'; v_yazi := 'telefonla doğrulandı';
        elsif n >= 2 then
          perform public.hesabi_koru(h.id);
          s := '{"arama": "korundu"}'; v_yazi := 'sayı üç kez uymadı, hesap korumaya alındı';
        else
          s := '{"arama": "uymadi"}';
        end if;
      when 'koru' then
        perform public.hesabi_koru(h.id);
        s := '{"arama": "korundu"}'; v_yazi := 'hesap korumaya alındı';
      when 'kendisi', 'gordum' then
        perform public.arama_kapat(v_id);
        s := '{"arama": "kapandi"}';
        v_yazi := case p_is ->> 'ne' when 'kendisi' then 'şifreyi kendisi değiştirmiş, bildirim kapandı' end;
      else
        s := '{"arama": "duruyor"}'; v_yazi := 'arandı, ulaşılamadı';
      end case;
    end if;
  when 'hesapAc' then
    -- Giriş hesabını işlev açar; burada yalnız izin ve bilgiler denetlenir.
    v_geri := false;
    j := p_is -> 'hesap';
    if length(btrim(coalesce(j ->> 'ad', ''))) not between 3 and 60 then
      raise exception 'Adını yaz.';
    end if;
    case j ->> 'tur'
    when 'ogrenci' then
      if coalesce(j ->> 'sinif', '') not in ('5', '6', '7', '8', '9', '10', '11', '12', 'Mezun') then
        raise exception 'Sınıfını seç.';
      end if;
      if not exists (select 1 from public.hesap where id::text = j ->> 'kocu' and rol = 'koc' and durum = 'acik') then
        raise exception 'Koçunu seç.';
      end if;
      if coalesce(j ->> 'paket', '') <> '' then
        perform gizli.yayindaki_paket(j ->> 'paket');
      end if;
      if not (j ->> 'sinif' in ('12', 'Mezun') and coalesce(j ->> 'veliAd', '') = '' and coalesce(j ->> 'veliTel', '') = '')
        and (length(btrim(coalesce(j ->> 'veliAd', ''))) not between 2 and 60 or gizli.telefon(j ->> 'veliTel') is null) then
        raise exception 'Velisinin adını ve 11 haneli telefonunu yaz.';
      end if;
    when 'veli' then
      if not exists (select 1 from public.ogrenci where id::text = j ->> 'ogr') then
        raise exception 'Öğrencisini seç.';
      end if;
    when 'koc', 'yonetici' then
      if btrim(coalesce(j ->> 'brans', '')) = '' then
        raise exception 'Branşını yaz.';
      end if;
    else raise exception 'Kim için olduğunu seç.';
    end case;
    if j ->> 'tur' <> 'ogrenci' and gizli.telefon(j ->> 'tel') is null then
      raise exception 'Telefonunu 05 ile başlayan 11 rakamla yaz.';
    end if;
    if v_kod is not null and not gizli.kod_taze(v_kod) then
      return jsonb_build_object('hal', 'kod', 'her', true);
    end if;
  when 'davetIptal' then
    if h.durum <> 'bekliyor' or h.rol not in ('koc', 'yonetici') then
      raise exception 'Bu davet artık beklemiyor.';
    end if;
    -- Daha önce çalışmış koçun hesabı kapalıya döner, hiç açılmamış davet listeden kalkar.
    perform gizli.hesabi_kapat(h.id, null, case when not exists (select 1 from public.ogrenci x where x.koc_id = h.id)
      and not exists (select 1 from public.yazisma y where y.koc_id = h.id) then 'iptal' end);
    v_yazi := 'davet iptal edildi';
  when 'kocSec' then
    if o.id is null or not exists (select 1 from public.hesap where id::text = p_is ->> 'koc' and rol = 'koc' and durum = 'acik') then
      raise exception 'Önce bir koç seç.';
    end if;
    perform public.koc_ata(h.id, (p_is ->> 'koc')::uuid);
    v_yazi := 'koçu değişti';
  when 'yenilemeYazildi' then
    k := gizli.yayindaki_paket(p_is ->> 'paket');
    select max(bitis) into v_gun from public.kayit_paketi where ogrenci_id = h.id and basladi <= v_bugun;
    v_gun := coalesce(v_gun, v_bugun + 14);
    -- Tarihli zamdan önce yenileyen bugünkü fiyatı öder.
    select least(v_gun, (x.gecerli_at at time zone 'Europe/Istanbul')::date - 1) into v_gun from (select 1) y left join lateral gizli.paket_ileri(k.id) x on true;
    v_fiyat := coalesce(gizli.gecerli_teklif((select teklif from gizli.kayit_teklifi where ogrenci_id = h.id), k.id), gizli.paket_fiyati_bugun(k.id));
    insert into gizli.kayit_teklifi (ogrenci_id, teklif) values (h.id, jsonb_build_object('paket', k.id, 'ad', k.ad, 'fiyat', v_fiyat / 100, 'son', v_gun))
    on conflict (ogrenci_id) do update set teklif = excluded.teklif;
    v_ktur := 'Fiyat'; v_yazi := 'yenileme yazısı veliye gönderildi';
  when 'kayitYenile' then
    if o.id is null then
      raise exception 'Bu iş yalnız öğrenci içindir.';
    end if;
    v_gun := gizli.kayit_ac(h.id, p_is ->> 'paket', (select teklif from gizli.kayit_teklifi where ogrenci_id = h.id));
    delete from gizli.kayit_teklifi where ogrenci_id = h.id;
    delete from gizli.hesap_kapanisi where hesap_id = h.id and kapandi is null and neden = 'Kayıt bitti';
    v_yazi := 'kaydı ' || to_char(v_gun, 'DD.MM.YYYY') || ' gününe uzadı';
  when 'kapat' then
    if o.id is null or h.durum = 'pasif' then
      raise exception 'Bu hesap buradan kapatılmaz.';
    end if;
    t := p_is ->> 'neden';
    v_gun := case t when 'Veli istedi' then v_bugun + 1 when 'Kayıt bitti' then greatest(v_bugun + 7, (select max(bitis) from public.kayit_paketi where ogrenci_id = h.id))
      when 'Güvenlik' then v_bugun when 'Yanlış açıldı' then v_bugun end;
    if v_gun is null then
      raise exception 'Önce nedeni seç.';
    end if;
    if v_gun = v_bugun then
      perform gizli.hesabi_kapat(h.id, t);
      v_yazi := 'hesabı kapatıldı, neden: ' || t;
    else
      insert into gizli.hesap_kapanisi (hesap_id, kapanacak, neden) values (h.id, v_gun, t)
      on conflict (hesap_id) do update set kapanacak = excluded.kapanacak, neden = excluded.neden;
      v_yazi := to_char(v_gun, 'DD.MM.YYYY') || ' günü kapanacak, neden: ' || t;
    end if;
  when 'kapatmaIptal' then
    delete from gizli.hesap_kapanisi where hesap_id = h.id and kapandi is null;
    v_yazi := 'kapatma iptal edildi';
  when 'yenidenAc' then
    if h.durum <> 'pasif' then
      raise exception 'Hesap zaten açık.';
    end if;
    if v_kod is not null and not gizli.kod_taze(v_kod) then
      return jsonb_build_object('hal', 'kod', 'her', true);
    end if;
    if h.rol in ('koc', 'yonetici') then
      update public.hesap set durum = 'bekliyor' where id = h.id;
      select x.jeton into t from public.davet_uret(h.id) x;
      update sunucu.davet set bitis = now() + interval '1 hour' where ozet = sunucu.davet_ozeti(t);
      s := jsonb_build_object('link', 'davet/' || t);
      v_geri := false;
    else
      -- Velisi, öğrenciyle birlikte kapandıysa birlikte açılır. Güvenlik için kapanan yeni bağlantı bekler.
      for v_id, t in
        select c.hesap_id, case when c.neden = 'Güvenlik' then 'bekliyor' else coalesce(c.once, 'bekliyor') end from gizli.hesap_kapanisi c
        where c.kapandi is not null and (c.hesap_id = h.id or c.hesap_id in (select veli_id from public.veli_ogrenci where ogrenci_id = h.id and koptu_at is null))
      loop
        update public.hesap set durum = t where id = v_id;
        if v_id = h.id then
          s := jsonb_build_object('yeniBaglanti', t = 'bekliyor');
        end if;
      end loop;
    end if;
    v_yazi := 'hesabı yeniden açıldı';
  when 'ayir' then
    if h.rol <> 'koc' or h.durum = 'pasif' then
      raise exception 'Yalnız koç ayrılabilir.';
    end if;
    select count(*) into n from public.ogrenci x join public.hesap y on y.id = x.id and y.durum <> 'pasif'
    where x.koc_id = h.id and not exists (select 1 from public.hesap z where z.id::text = p_is -> 'yeni' ->> x.id::text and z.rol = 'koc' and z.durum = 'acik' and z.id <> h.id);
    if n > 0 then
      raise exception '% öğrencinin koçu seçilmedi.', n;
    end if;
    n := 0;
    for v_id in select x.id from public.ogrenci x join public.hesap y on y.id = x.id and y.durum <> 'pasif' where x.koc_id = h.id loop
      perform public.koc_ata(v_id, (p_is -> 'yeni' ->> v_id::text)::uuid);
      if btrim(coalesce(p_is ->> 'not', '')) <> '' then
        insert into public.devir_notu (ogrenci_id, govde) values (v_id, left(btrim(p_is ->> 'not'), 600))
        on conflict (ogrenci_id) do update set govde = excluded.govde, an = now();
      end if;
      n := n + 1;
    end loop;
    perform gizli.hesabi_kapat(h.id, 'Ayrıldı');
    v_yazi := format('ayrıldı, %s öğrencisi devredildi', n);
  when 'kes' then
    if h.id = auth.uid() then
      raise exception 'Kendi erişimini kesemezsin.';
    end if;
    if h.rol not in ('koc', 'yonetici') or h.durum = 'pasif' then
      raise exception 'Bu hesap buradan kapatılmaz.';
    end if;
    if v_kod is not null and not gizli.kod_taze(v_kod) then
      return jsonb_build_object('hal', 'kod', 'her', true);
    end if;
    perform gizli.hesabi_kapat(h.id, 'Erişimi kesildi');
    delete from gizli.unite_gonderi where kim = btrim(h.ad || ' ' || h.soyad);
    v_yazi := 'erişimi hemen kesildi'; v_geri := false;
  when 'veriSil' then
    if o.id is null then
      raise exception 'Bu iş yalnız öğrenci içindir.';
    end if;
    if p_is ->> 'kim' = 'kendi' and o.sinif not in ('12', 'mezun') then
      raise exception 'Bu sınıfta isteği yalnız velisi verebilir.';
    end if;
    if p_is ->> 'kim' <> 'kendi' and not exists (select 1 from public.veli_ogrenci where ogrenci_id = h.id and koptu_at is null) then
      raise exception 'Önce velisinin hesabını ekle.';
    end if;
    if (p_is ->> 'dogrulandi')::boolean is not true then
      raise exception 'Önce isteği doğrula.';
    end if;
    if p_is ->> 'kim' <> 'kendi' and (p_is ->> 'haber')::boolean is not true then
      raise exception 'Önce öğrenciye haber ver.';
    end if;
    if gizli.sade(p_is ->> 'ad') <> gizli.sade(btrim(h.ad || ' ' || h.soyad)) then
      raise exception 'Ad aynı değil: %', btrim(h.ad || ' ' || h.soyad);
    end if;
    if not gizli.kod_taze(v_kod) then
      return jsonb_build_object('hal', 'kod', 'her', true);
    end if;
    -- Önce kapanır ve listeden kalkar. Giriş hesabını işlev siler, bağlı bütün kayıtlar onunla gider.
    perform gizli.hesabi_kapat(h.id, null, 'silinecek');
    update gizli.hesap_kapanisi set gizle = 'silinecek' where hesap_id = h.id;
    s := jsonb_build_object('silinecek', (select jsonb_agg(c.hesap_id) from gizli.hesap_kapanisi c where c.gizle = 'silinecek'
      and (c.hesap_id = h.id or c.hesap_id in (select veli_id from public.veli_ogrenci where ogrenci_id = h.id))));
    v_yazi := case p_is ->> 'kim' when 'kendi' then 'kendi' else 'veli' end || ' isteğiyle kalıcı silindi'; v_geri := false;

  -- ------------------------------ paketler
  when 'paketTaslak', 'paketYayinla' then
    v_ktur := 'Fiyat';
    j := gizli.paket_alani(p_is -> 'alan');
    if j ->> 'ad' = '' then
      raise exception 'En azından paketin adını yaz.';
    end if;
    if v_tur = 'paketTaslak' then
      if k.id is null then
        insert into public.paket (ad, sure_ay, sira, taslak) values (j ->> 'ad', 1, (select coalesce(max(sira), 0) + 1 from public.paket), j);
      else
        update public.paket set taslak = j, ad = case when yayin then ad else j ->> 'ad' end where id = k.id;
      end if;
      v_yazi := (j ->> 'ad') || ': taslak kaydedildi';
    else
      if (j ->> 'fiyat')::bigint < 1 or (j ->> 'ay')::int < 1 or (j ->> 'gorusme')::int < 1 or j ->> 'icerik' = '' or j ->> 'iade' = '' then
        raise exception 'Yayınlamak için eksik var.';
      end if;
      if gizli.sade(j::text) ~ 'garanti|kesin kazan' then
        raise exception 'Garanti sözünü çıkarmadan yayınlanamaz.';
      end if;
      v_gun := nullif(p_is ->> 'gun', '')::date;
      if v_gun <= v_bugun then
        raise exception 'En erken yarını seç.';
      end if;
      if not gizli.kod_taze(v_kod) then
        return jsonb_build_object('hal', 'kod', 'her', false);
      end if;
      if k.id is null then
        insert into public.paket (ad, sure_ay, sira) values (j ->> 'ad', 1, (select coalesce(max(sira), 0) + 1 from public.paket)) returning * into k;
      end if;
      v_fiyat := case when k.yayin then gizli.paket_fiyati_bugun(k.id) end;
      update public.paket set ad = j ->> 'ad', sure_ay = (j ->> 'ay')::int, gorusme_sayisi = (j ->> 'gorusme')::int, iade = j ->> 'iade', yayin = true, taslak = null,
        dahil = array(select btrim(x) from regexp_split_to_table(j ->> 'icerik', E'\n') x where btrim(x) <> ''),
        gorunurluk = case j ->> 'gor' when 'herkes' then 'acik' else j ->> 'gor' end,
        -- Kapatılan bağlantı yeniden açılınca eskisi çalışmaz.
        baglanti_kodu = case when k.yayin and k.gorunurluk = 'baglanti' then k.baglanti_kodu else gen_random_uuid() end
      where id = k.id;
      if v_fiyat is distinct from (j ->> 'fiyat')::bigint * 100 then
        delete from public.paket_fiyati where paket_id = k.id and gecerli_at > now();
        insert into public.paket_fiyati (paket_id, tutar_kurus, gecerli_at) values (k.id, (j ->> 'fiyat')::bigint * 100,
          case when v_fiyat is null or v_gun is null then now() else v_gun::timestamp at time zone 'Europe/Istanbul' end);
      end if;
      v_yazi := format('%s: %s. Fiyatı görenler: %s', j ->> 'ad', case
        when v_fiyat is null or v_fiyat = (j ->> 'fiyat')::bigint * 100 then 'yayınlandı'
        when v_gun is not null then format('%s günü %s TL olacak', to_char(v_gun, 'DD.MM.YYYY'), j ->> 'fiyat')
        else format('%s TL yerine %s TL', v_fiyat / 100, j ->> 'fiyat') end,
        case j ->> 'gor' when 'herkes' then 'herkes' when 'baglanti' then 'bağlantısı olan' else 'kapalı' end);
    end if;
  when 'paketSira' then
    v_ktur := 'Fiyat';
    -- Sıra baştan yazılır, komşusuyla yer değiştirir.
    with l as (select id, row_number() over (order by sira, ad, id) as no from public.paket where atildi is null),
      b as (select no from l where id = k.id),
      y as (select l.id, case when l.no = b.no then least(greatest(b.no + sign((p_is ->> 'yon')::int), 1), (select count(*) from l)) when l.no = b.no + sign((p_is ->> 'yon')::int) then b.no else l.no end as no from l, b)
    update public.paket p set sira = y.no from y where y.id = p.id and p.sira <> y.no;
    v_yazi := k.ad || ': sırası değişti';
  when 'taslakSil' then
    if not k.yayin then
      raise exception 'Bu paket yayında değil.';
    end if;
    update public.paket set taslak = null where id = k.id;
    v_ktur := 'Fiyat'; v_yazi := k.ad || ': taslak silindi';
  when 'ileriIptal' then
    delete from public.paket_fiyati where paket_id = k.id and gecerli_at > now();
    v_ktur := 'Fiyat'; v_yazi := k.ad || ': tarihli fiyat iptal edildi';
  when 'paketAt' then
    -- Çöpteki paket son hâliyle taslağa döner.
    update public.paket set atildi = v_bugun, taslak = gizli.paket_alani(gizli.paket_json(k)) || '{"gor": "kapali"}', yayin = false, gorunurluk = 'kapali' where id = k.id;
    v_ktur := 'Fiyat'; v_yazi := k.ad || ': çöp kutusuna atıldı';
  when 'copGeri' then
    update public.paket set atildi = null where id = k.id;
    v_ktur := 'Fiyat'; v_yazi := k.ad || ': çöp kutusundan alındı';
  when 'copSil' then
    if gizli.sade(p_is ->> 'ad') <> gizli.sade(k.ad) then
      raise exception 'Ad aynı değil: %', k.ad;
    end if;
    if not gizli.kod_taze(v_kod) then
      return jsonb_build_object('hal', 'kod', 'her', true);
    end if;
    delete from public.paket where id = k.id;
    v_ktur := 'Fiyat'; v_yazi := k.ad || ': kalıcı silindi'; v_geri := false;
  when 'fiyatlariKapat' then
    update public.paket set gorunurluk = 'kapali', baglanti_kodu = gen_random_uuid(), taslak = case when taslak is not null then taslak || '{"gor": "kapali"}' end
    where gorunurluk <> 'kapali' or taslak ->> 'gor' <> 'kapali';
    v_ktur := 'Fiyat'; v_yazi := 'Bütün fiyatlar ziyaretçiye kapatıldı';

  -- ------------------------------ bilgi istekleri
  when 'istekDonuldu', 'istekKapat' then
    update gizli.bilgi_istegi set durum = case v_tur when 'istekKapat' then 'Kapandı' else 'Dönüldü' end where id = i.id;
    v_ktur := 'Fiyat'; v_yazi := case v_tur when 'istekKapat' then 'Bir bilgi isteği kapandı' else 'Bir bilgi isteğine dönüldü' end;
  when 'istekSil' then
    delete from gizli.bilgi_istegi where id = i.id;
    v_ktur := 'Fiyat'; v_yazi := 'Bir bilgi isteği silindi'; v_geri := false;
  when 'teklif' then
    k := gizli.yayindaki_paket(p_is ->> 'paket');
    v_fiyat := gizli.paket_fiyati_bugun(k.id);
    -- Süresi dolmamış daha düşük söz korunur.
    if gizli.gecerli_teklif(i.teklif, k.id) < v_fiyat then
      j := i.teklif;
    else
      j := jsonb_build_object('paket', k.id, 'ad', k.ad, 'fiyat', v_fiyat / 100, 'son', v_bugun + 14);
    end if;
    update gizli.bilgi_istegi set durum = 'Dönüldü', teklif = j where id = i.id;
    v_ktur := 'Fiyat'; v_yazi := format('Bir bilgi isteğine %s TL yazılı fiyat verildi', j ->> 'fiyat');

  -- ------------------------------ konular
  when 'uniteGonder', 'konuYeniden' then
    t := case v_tur when 'uniteGonder' then btrim(p_is ->> 'kim') else u.onaylayan end;
    if length(coalesce(t, '')) not between 3 and 60 then
      raise exception 'Önce öğretmeni seç ya da adını yaz.';
    end if;
    delete from gizli.unite_gonderi where konu_id = u.id;
    insert into gizli.unite_gonderi (konu_id, kim) values (u.id, t);
    if v_tur = 'konuYeniden' then
      update public.konu set yeniden = v_bugun where ayri is not null and id in (select x.id from gizli.unite_konulari(u.id) x);
    end if;
    v_ktur := 'Konu'; v_yazi := u.ad || case v_tur when 'konuYeniden' then ': ayrılan konu yeniden gönderildi' else ': onay için öğretmene gönderildi' end;
  when 'uniteVazgec' then
    delete from gizli.unite_gonderi where konu_id = u.id;
    v_ktur := 'Konu'; v_yazi := u.ad || ': onaylayan değişecek'; v_geri := false;
  when 'uniteKaldir' then
    delete from gizli.unite_gonderi where konu_id = u.id;
    update public.konu set onaylayan = null, onay_at = null where (id = u.id or ust_id = u.id) and onay_at is not null;
    v_ktur := 'Konu'; v_yazi := u.ad || ': yayından kaldırıldı';

  -- ------------------------------ sınav kuralları
  when 'kuralKesinlestir', 'kuralDuzelt' then
    v_ktur := 'Şablon';
    j := p_is -> 'sayilar';
    if coalesce((j ->> 'oran')::int, 0) not between 1 and 10 or exists (select 1 from jsonb_array_elements_text((j -> 'soru') || (j -> 'sure')) x where coalesce(x::int, 0) < 1) then
      raise exception 'Boş ya da sıfır bırakma.';
    end if;
    select count(*) into n from public.sinav_sablonu_ders where sablon_id = sb.id;
    if n <> jsonb_array_length(j -> 'soru') or jsonb_array_length(sb.sureler) <> jsonb_array_length(j -> 'sure') then
      raise exception 'Bu kural bu arada değişti. Yeniden aç.';
    end if;
    t := sb.ad || ': giriş hatası düzeltildi';
    if v_tur = 'kuralKesinlestir' then
      if btrim(coalesce(p_is ->> 'kaynak', '')) = '' then
        raise exception 'Kılavuzun adını ya da bağlantısını yaz.';
      end if;
      t := sb.ad || ': kural kesinleşti';
      -- Sayısı değişen kuralla hesaplanmış deneme varsa eski sürüm olduğu gibi kalır.
      if gizli.kural_farkli(sb, j) then
        t := sb.ad || ': yeni sürüm açıldı';
        if exists (select 1 from public.deneme where sablon_id = sb.id and silindi_at is null) then
          update public.sinav_sablonu set gecerli = false where id = sb.id;
          insert into public.sinav_sablonu (ad, sinav, yil, yanlis_goturen, yayinda, kok, surum, sureler) values (sb.ad, sb.sinav, sb.yil, sb.yanlis_goturen, true, sb.kok, sb.surum + 1, sb.sureler)
          returning id into v_id;
          insert into public.sinav_sablonu_ders (sablon_id, ders_id, soru_sayisi, katsayi, sure_dk, bolum, alanlar)
          select v_id, ders_id, soru_sayisi, katsayi, sure_dk, bolum, alanlar from public.sinav_sablonu_ders where sablon_id = sb.id;
          sb.id := v_id;
        end if;
      end if;
      update public.sinav_sablonu set durum = 'kesin', yayinda = true, kaynak = left(btrim(p_is ->> 'kaynak'), 600) where id = sb.id;
    elsif btrim(coalesce(p_is ->> 'neden', '')) = '' then
      raise exception 'Önce nedeni seç.';
    end if;
    update public.sinav_sablonu set yanlis_goturen = (j ->> 'oran')::int,
      sureler = (select coalesce(jsonb_agg(x.e || jsonb_build_object('dakika', (j -> 'sure' ->> (x.no - 1)::int)::int) order by x.no), '[]') from jsonb_array_elements(sb.sureler) with ordinality x (e, no))
    where id = sb.id;
    update public.sinav_sablonu_ders sd set soru_sayisi = (j -> 'soru' ->> (x.no - 1)::int)::int, katsayi = coalesce(nullif((j -> 'katsayi' ->> (x.no - 1)::int)::numeric, 0), sd.katsayi)
    from (select ders_id, row_number() over (order by d.sira, d.ad) as no from public.sinav_sablonu_ders y join public.ders d on d.id = y.ders_id where y.sablon_id = sb.id) x
    where sd.sablon_id = sb.id and sd.ders_id = x.ders_id;
    v_yazi := t;

  -- ------------------------------ kurum ayarları
  when 'tatilEkle', 'tatilSil' then
    v_ktur := 'Ayar'; v_geri := false;
    v_gun := (p_is ->> 'gun')::date;
    if v_gun is null or v_gun not between v_bugun and v_bugun + 730 then
      raise exception 'Bugünden sonraki bir gün seç.';
    end if;
    if v_tur = 'tatilEkle' then
      t := left(btrim(coalesce(p_is ->> 'ad', '')), 80);
      if t = '' then
        raise exception 'Tatilin adını yaz.';
      end if;
      insert into public.tatil (gun, ad) values (v_gun, t) on conflict (gun) do update set ad = excluded.ad;
      v_yazi := format('%s tatil: %s', to_char(v_gun, 'DD.MM.YYYY'), t);
    else
      delete from public.tatil where gun = v_gun;
      v_yazi := format('%s tatil olmaktan çıktı', to_char(v_gun, 'DD.MM.YYYY'));
    end if;
  when 'sorumluSec' then
    v_ktur := 'Ayar'; v_geri := false;
    if v_id is not null and not exists (select 1 from public.hesap where id = v_id and rol = 'yonetici' and durum = 'acik') then
      raise exception 'Bu hesap artık yok.';
    end if;
    update public.ayar set deger = coalesce(to_jsonb(v_id), 'null') where anahtar = 'kurum_sorumlusu';
    v_yazi := coalesce('Koç izindeyken sorumlu: ' || (select btrim(ad || ' ' || soyad) from public.hesap where id = v_id), 'Koç izindeyken sorumlu kaldırıldı');

  when 'geriAl' then
    select * into g from gizli.geri_is where yapan_id = auth.uid() and an > now() - interval '10 minutes' and tur <> '';
    if not found then
      raise exception 'Artık geri alınamıyor.';
    end if;
    perform gizli.geri_al(auth.uid());
    delete from gizli.geri_is where yapan_id = auth.uid();
    v_ktur := g.tur; v_yazi := g.yazi || ', geri alındı'; v_kayit := g.hesap_id::text; v_geri := false;
  else
    raise exception 'Bu iş bilinmiyor.';
  end case;

  perform set_config('yonetim.yapan', '', true);
  if v_yazi is not null then
    insert into public.islem_kaydi (yapan_id, tablo, islem, kayit_id, ogrenci_id, tur, yazi) values (auth.uid(), 'panel', v_tur, v_kayit, o.id, v_ktur, v_yazi);
  end if;
  if v_geri then
    update gizli.geri_is set tur = v_ktur, yazi = v_yazi, hesap_id = v_kayit::uuid where yapan_id = auth.uid();
  elsif v_tur <> 'geriAl' then
    delete from gizli.geri_is where yapan_id = auth.uid();
  end if;
  return s || '{"hal": "tamam"}';
end $$;

-- Formdan gelen paket alanları: yalnız bilinenler, sınırları içinde.
create function gizli.paket_alani(p jsonb) returns jsonb
language plpgsql set search_path = ''
as $$
begin
  if coalesce(p ->> 'gor', '') not in ('kapali', 'baglanti', 'herkes') or coalesce((p ->> 'fiyat')::numeric, 0) not between 0 and 10000000
    or coalesce((p ->> 'ay')::numeric, 0) not between 0 and 60 or coalesce((p ->> 'gorusme')::numeric, 0) not between 0 and 500 then
    raise exception 'Paketin sayılarından biri uymuyor.';
  end if;
  return jsonb_build_object('ad', left(btrim(coalesce(p ->> 'ad', '')), 60), 'fiyat', coalesce((p ->> 'fiyat')::numeric, 0)::int, 'ay', coalesce((p ->> 'ay')::numeric, 0)::int,
    'gorusme', coalesce((p ->> 'gorusme')::numeric, 0)::int, 'icerik', left(btrim(coalesce(p ->> 'icerik', '')), 1000), 'iade', left(btrim(coalesce(p ->> 'iade', '')), 1000), 'gor', p ->> 'gor');
end $$;

create function gizli.kural_farkli(sb public.sinav_sablonu, p jsonb) returns boolean
language sql stable set search_path = ''
as $$
  select sb.yanlis_goturen <> (p ->> 'oran')::int
    or exists (select 1 from jsonb_array_elements(sb.sureler) with ordinality x (e, no) where (x.e ->> 'dakika')::int <> (p -> 'sure' ->> (x.no - 1)::int)::int)
    or exists (select 1 from (select sd.soru_sayisi, sd.katsayi, row_number() over (order by d.sira, d.ad) as no
        from public.sinav_sablonu_ders sd join public.ders d on d.id = sd.ders_id where sd.sablon_id = sb.id) y
      where y.soru_sayisi <> (p -> 'soru' ->> (y.no - 1)::int)::int or y.katsayi <> coalesce(nullif((p -> 'katsayi' ->> (y.no - 1)::int)::numeric, 0), y.katsayi))
$$;

-- Ayrılan koçun yeni koça notu. Özel notların yerine geçmez, yönetici yazar.
create table public.devir_notu (
  ogrenci_id uuid primary key references public.ogrenci (id) on delete cascade,
  govde text not null check (length(govde) between 1 and 600),
  an timestamptz not null default now()
);
alter table public.devir_notu enable row level security;
revoke all on public.devir_notu from anon, authenticated;
grant select on public.devir_notu to authenticated;
create policy oku on public.devir_notu for select to authenticated using (ogrenci_id in (select gizli.yonettigim()));

-- ---------------------------------------------------------------- ziyaretçi ve branş öğretmeni (yalnız işlevden)

create function sunucu.paketleri_gor(p_link text) returns jsonb
language sql stable set search_path = ''
as $$
  with l as (
    select x.x, k.sira, k.ad as sirala from public.paket k, gizli.paket_json(k) x (x) where k.yayin and k.atildi is null
  ), kendi as (select * from l where l.x ->> 'gor' = 'baglanti' and l.x ->> 'link' = p_link)
  select jsonb_build_object(
    'paketler', coalesce((select jsonb_agg((y.x - 'taslak') || case when y.x ->> 'gor' <> 'herkes' and not exists (select 1 from kendi) then '{"fiyat": 0, "beri": null, "ileri": null, "link": null}'::jsonb else '{}' end order by y.sira, y.sirala)
      from l y where not exists (select 1 from kendi) or y.x ->> 'link' = p_link), '[]'),
    'tarih', gizli.bugun(),
    'tatiller', (select coalesce(jsonb_agg(t.gun), '[]') from public.tatil t where t.gun between gizli.bugun() and gizli.bugun() + 30))
$$;

create function sunucu.bilgi_iste(p jsonb) returns uuid
language plpgsql set search_path = ''
as $$
declare
  v_kod uuid;
begin
  if length(btrim(coalesce(p ->> 'ad', ''))) not between 2 and 60 or coalesce(p ->> 'kim', '') not in ('Veli', 'Öğrenci')
    or coalesce(p ->> 'sinif', '') not in ('7', '8', '9', '10', '11', '12', 'Mezun') or (p ->> 'kim' = 'Öğrenci' and p ->> 'sinif' not in ('12', 'Mezun'))
    or (gizli.telefon(p ->> 'tel') is null and coalesce(p ->> 'eposta', '') !~ '^[^\s@]{1,60}@[^\s@]+\.[^\s@]{2,20}$') then
    raise exception 'Form eksik' using errcode = '42501';
  end if;
  insert into gizli.bilgi_istegi (ad, kim, sinif, tel, eposta, tanitim)
  values (btrim(p ->> 'ad'), p ->> 'kim', gizli.sinif_yaz(lower(p ->> 'sinif'), null), case when gizli.telefon(p ->> 'tel') is not null then p ->> 'tel' end, left(p ->> 'eposta', 120), coalesce((p ->> 'tanitim')::boolean, false))
  returning sil_kodu into v_kod;
  return v_kod;
end $$;

create function sunucu.bilgi_sil(p_kod text) returns void
language sql set search_path = ''
as $$ delete from gizli.bilgi_istegi where sil_kodu::text = p_kod $$;

create function sunucu.onay_sayfasi(p_link text) returns jsonb
language sql stable set search_path = ''
as $$
  select jsonb_build_object('kim', g.kim, 'unite', x.x - 'plan' - 'gonder' - 'onay' - 'grup' - 'id')
  from gizli.unite_gonderi g join public.konu u on u.id = g.konu_id, gizli.unite_json(u) x (x) where g.link::text = p_link
$$;

-- Öğretmenin yanıtı ünitenin son hâlini belirler. Hepsi ayrıldıysa ünite kapalı kalır.
create function sunucu.onay_gonder(p_link text, p_yanit jsonb) returns boolean
language plpgsql set search_path = ''
as $$
declare
  g gizli.unite_gonderi;
  u public.konu;
  k record;
  y jsonb;
  n int := 0;
begin
  select * into g from gizli.unite_gonderi where link::text = p_link for update;
  if not found then
    return false;
  end if;
  select * into u from public.konu where id = g.konu_id for update;
  if jsonb_array_length(p_yanit -> 'konular') <> (select count(*) from gizli.unite_konulari(u.id)) then
    return false;
  end if;
  for k in select x.id, row_number() over (order by x.sira, x.ad, x.id) as no from gizli.unite_konulari(u.id) x loop
    y := p_yanit -> 'konular' -> (k.no - 1)::int;
    if coalesce(y ->> 'ayri', '') = '' and u.program = 'maarif' and (coalesce(y ->> 'fark', '') not in ('Aynı', 'Kısmen', 'Yeni') or (y ->> 'fark' = 'Kısmen' and length(btrim(coalesce(y ->> 'not', ''))) < 3)) then
      return false;
    end if;
    if coalesce(y ->> 'ayri', '') not in ('', 'Bilgi yanlış', 'Sınıfa uygun değil', 'Kaynak eksik') then
      return false;
    end if;
    if coalesce(y ->> 'ayri', '') <> '' then
      update public.konu set ayri = y ->> 'ayri', fark = null, fark_notu = null, yeniden = null, onaylayan = null, onay_at = null where id = k.id;
    else
      n := n + 1;
      update public.konu set ayri = null, yeniden = null, onaylayan = g.kim, onay_at = now(), fark = case when u.program = 'maarif' then y ->> 'fark' end,
        fark_notu = left(nullif(btrim(y ->> 'not'), ''), 600) where id = k.id;
      update public.konu_esleme set tur = case y ->> 'fark' when 'Aynı' then 'ayni' when 'Kısmen' then 'kismen' else 'yeni' end where yeni_id = k.id and u.program = 'maarif';
    end if;
  end loop;
  update public.konu set onaylayan = case when n > 0 then g.kim end, onay_at = case when n > 0 then now() end where id = u.id;
  delete from gizli.unite_gonderi where konu_id = u.id;
  insert into public.islem_kaydi (tablo, islem, kayit_id, tur, yazi, yapan_ad) select 'konu', 'onay', u.id::text, 'Konu',
    u.ad || case when n > 0 then format(': %s konu onaylandı', n) else ': hepsi ayrıldı' end, g.kim || ', ' || lower(d.ad) || ' öğretmeni' from public.ders d where d.id = u.ders_id;
  return true;
end $$;

-- ---------------------------------------------------------------- günde bir

-- Günü gelen hesabı kapatır; 90 günlük bilgi isteğini ve 30 günlük çöpü siler.
create function sunucu.yonetim_gunluk() returns void
language plpgsql set search_path = ''
as $$
declare r record;
begin
  for r in select hesap_id, neden from gizli.hesap_kapanisi where kapandi is null and kapanacak <= gizli.bugun() loop
    perform gizli.hesabi_kapat(r.hesap_id, r.neden);
  end loop;
  delete from gizli.bilgi_istegi where geldi <= gizli.bugun() - 90;
  delete from public.paket where atildi <= gizli.bugun() - 30;
end $$;

create or replace function sunucu.silinecekler() returns table (hesap_id uuid, rol text)
language sql stable set search_path = ''
as $$
  with giden as (
    select o.id from public.ogrenci o where make_date(o.sinav_yili + 1, 7, 1) <= gizli.bugun()
    union
    select c.hesap_id from gizli.hesap_kapanisi c join public.ogrenci o on o.id = c.hesap_id where c.gizle = 'silinecek'
  )
  select id, 'ogrenci' from giden
  union all
  select h.id, 'veli' from public.hesap h
  where h.rol = 'veli' and not exists (
    select 1 from public.veli_ogrenci vo where vo.veli_id = h.id and vo.koptu_at is null and vo.ogrenci_id not in (select id from giden)
  )
  union all
  -- Hiç kullanılmamış davet.
  select h.id, h.rol from gizli.hesap_kapanisi c join public.hesap h on h.id = c.hesap_id where c.gizle = 'iptal' and c.kapandi < gizli.bugun()
$$;

-- ---------------------------------------------------------------- izinler

grant execute on function public.yonetim_oku(), public.kurum_sorumlusu(), public.yonetim_yap(jsonb) to authenticated;
grant all on public.devir_notu to service_role;
grant all on all tables in schema gizli to service_role;
grant execute on all functions in schema public, gizli, sunucu to service_role;

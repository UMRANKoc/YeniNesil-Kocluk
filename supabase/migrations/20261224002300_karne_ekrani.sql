-- Karne ekranları: okunan karneleri yazma, koçun kararları, öğrencinin kontrolü, denemelerden koça düşen notlar.
-- Karne yükleyenin cihazında okunur. Dosya, TC kimlik no, okul numarası ve sıralama buraya hiç gelmez.

create table gizli.deneme_notu_bakildi (
  koc_id uuid not null references public.hesap (id) on delete cascade,
  not_id text not null check (length(not_id) <= 120),
  an timestamptz not null default now(),
  primary key (koc_id, not_id)
);
alter table gizli.deneme_notu_bakildi enable row level security;

-- ---------------------------------------------------------------- yükleme

-- p_durum: okundu, okunamadi, karne_degil, taninmadi, baskasinin.
-- p_karneler: sunucu.karne_ekle ile aynı alanlar; koçta ayrıca kisi, neden, adaylar.
create function public.karne_yukle(p_durum text, p_karneler jsonb default '[]') returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_ben uuid := gizli.ben_ogrenci();
  v_dosya uuid;
  v_karne uuid;
  v_kisi uuid;
  x jsonb;
begin
  perform gizli.yetki(v_ben is not null or gizli.personel_mi());
  if not gizli.ayar_acik('karne_yukleme_acik') then
    raise exception 'Karne yükleme şu an kapalı';
  end if;
  if p_durum is null or p_durum not in ('okundu', 'okunamadi', 'karne_degil', 'taninmadi', 'baskasinin')
    or jsonb_typeof(p_karneler) <> 'array' or (p_durum = 'okundu') <> (jsonb_array_length(p_karneler) > 0) then
    raise exception 'Karne okunamadı';
  end if;
  if jsonb_array_length(p_karneler) > (case when v_ben is null then 400 else 1 end) or length(p_karneler::text) > 6000000 then
    raise exception 'Dosyada çok fazla karne var, bölüp yükle';
  end if;
  -- Aynı anda tek yükleme durur, yenisi eskisinin yerine geçer. Kaydedilenlere dokunulmaz.
  perform 1 from public.hesap where id = auth.uid() for update;
  perform sunucu.karne_dosyasi_silindi(f.id) from public.karne_dosyasi f where f.yukleyen_id = auth.uid();
  insert into public.karne_dosyasi (yukleyen_id, ogrenci_id, durum) values (auth.uid(), v_ben, p_durum) returning id into v_dosya;
  for x in select e from jsonb_array_elements(p_karneler) with ordinality as l (e, n) order by n loop
    if v_ben is not null then
      -- Ad cihazda karşılaştırıldı, buraya yazılmaz.
      x := x - 'karnedeki_ad' - 'karnedeki_sinif';
    end if;
    v_karne := sunucu.karne_ekle(v_dosya, x);
    if v_ben is null then
      v_kisi := (x ->> 'kisi')::uuid;
      perform gizli.yetki(v_kisi is null or v_kisi in (select gizli.yonettigim()));
    else
      v_kisi := v_ben;
    end if;
    update public.karne set ogrenci_id = v_kisi, okunan = dersler, neden = x ->> 'neden',
      adaylar = array(select o from gizli.yonettigim() o where jsonb_exists(coalesce(x -> 'adaylar', '[]'), o::text))
    where id = v_karne;
  end loop;
end $$;

-- ---------------------------------------------------------------- okuma

-- Kaydedilen karnede işaretler kazanımlardan gelir. Programa seçilmiş konular durur.
create function gizli.karne_isaretle(p_deneme uuid) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  update public.deneme_eksigi set isaretli = false where deneme_id = p_deneme;
  insert into public.deneme_eksigi (deneme_id, ogrenci_id, konu_id)
  select distinct dk.deneme_id, dk.ogrenci_id, z.konu_id
  from public.deneme_kazanimi dk join public.kazanim z on z.id = dk.kazanim_id
  where dk.deneme_id = p_deneme and z.konu_id is not null
  on conflict (deneme_id, konu_id) do update set isaretli = true;
  delete from public.deneme_eksigi where deneme_id = p_deneme and not programa and not isaretli;
  -- Kaçan soru yoksa seçecek konu da yoktur.
  if not exists (select 1 from public.deneme_ders where deneme_id = p_deneme and yanlis + bos > 0) then
    perform public.deneme_konu_sec(p_deneme, '{}');
  end if;
end $$;

-- Karnelerdeki cümlelere elle kurulmuş bağlar.
create function gizli.karne_baglari(p_dosya uuid) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object('yayin', z.yayin, 'ders_id', z.ders_id, 'cumle', z.cumle, 'konu_id', z.konu_id)), '[]')
  from public.kazanim z
  where (z.konu_id is not null or z.baglanmasin) and z.baglayan_id is not null and exists (
    select 1 from public.karne k cross join lateral jsonb_to_recordset(k.kazanimlar) as y (ders_id uuid, cumle text)
    where k.dosya_id = p_dosya and y.ders_id = z.ders_id and gizli.sade(k.yayin) = gizli.sade(z.yayin) and gizli.sade(y.cumle) = gizli.sade(z.cumle))
$$;

-- Öğrencinin kontrol bekleyen karnesi.
create function public.karnem() returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object('acik', gizli.ayar_acik('karne_yukleme_acik'),
    -- Koçun yüklediği, öğrencinin daha bakmadığı karnelerin sınavı: YKS'de öbür sekmede olabilir.
    'gelen', (select coalesce(jsonb_agg(distinct d.sablon_id), '[]') from public.karne k join public.deneme d on d.id = k.deneme_id and d.silindi_at is null and d.itiraz_at is null
      where k.ogrenci_id = gizli.ben_ogrenci() and k.yukleyen_id <> k.ogrenci_id and k.durum = 'kaydedildi' and k.ogrenci_bakti_at is null)) || coalesce((
    select jsonb_build_object('durum', f.durum, 'baglar', gizli.karne_baglari(f.id), 'karne', (
      select jsonb_build_object('sablon_id', k.sablon_id, 'yayin', k.yayin, 'ad', k.ad, 'tarih', k.tarih, 'dersler', k.okunan, 'kazanimlar', k.kazanimlar, 'toplam', k.toplam_net)
      from public.karne k where k.dosya_id = f.id and k.durum = 'bekliyor' limit 1))
    from public.karne_dosyasi f
    where f.ogrenci_id = gizli.ben_ogrenci() and f.yuklendi_at > now() - interval '24 hours'
      and (f.durum <> 'okundu' or exists (select 1 from public.karne k where k.dosya_id = f.id and k.durum = 'bekliyor'))
    order by f.yuklendi_at desc limit 1), '{}')
$$;

-- Bugün ekranının kartı: istendi, okundu, geldi.
create function public.karne_haberi() returns text
language sql stable security definer set search_path = ''
as $$
  select case
    when exists (select 1 from public.karne k join public.deneme d on d.id = k.deneme_id and d.silindi_at is null and d.itiraz_at is null
      where k.ogrenci_id = gizli.ben_ogrenci() and k.yukleyen_id <> k.ogrenci_id and k.durum = 'kaydedildi' and k.ogrenci_bakti_at is null) then 'geldi'
    when not gizli.ayar_acik('karne_yukleme_acik') then null
    when public.karnem() ->> 'durum' = 'okundu' then 'okundu'
    -- Bu arada elle girdiyse yeniden istenmez.
    when exists (select 1 from public.karne k join public.karne_dosyasi f on f.id = k.dosya_id where k.ogrenci_id = gizli.ben_ogrenci() and k.durum = 'istendi'
      and not exists (select 1 from public.deneme d where d.ogrenci_id = k.ogrenci_id and d.tarih = k.tarih and d.girildi_at > f.yuklendi_at and d.silindi_at is null)) then 'istendi'
  end
$$;

-- Koçun son yüklemesi, kararları ve öğrencilerinin denemelerinden düşen notlar.
create function public.karneleri_oku() returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_dosya uuid;
begin
  perform gizli.yetki(gizli.personel_mi());
  select f.id into v_dosya from public.karne_dosyasi f
  where f.yukleyen_id = auth.uid() and f.ogrenci_id is null and f.yuklendi_at > now() - interval '7 days'
  order by f.yuklendi_at desc limit 1;
  return jsonb_build_object(
    'acik', gizli.ayar_acik('karne_yukleme_acik'),
    'ogrenciler', (
      select coalesce(jsonb_agg(jsonb_build_object('id', o.id, 'ad', concat_ws(' ', h.ad, h.soyad), 'sinif', concat_ws('/', o.sinif, o.sube), 'sinav', o.sinav, 'yil', o.sinav_yili)
        order by h.ad, h.soyad), '[]')
      from public.ogrenci o join public.hesap h on h.id = o.id where h.durum <> 'pasif' and o.id in (select gizli.yonettigim())),
    'dosya', (
      select jsonb_build_object('yuklendi', f.yuklendi_at, 'durum', f.durum,
        'karneler', (select coalesce(jsonb_agg(jsonb_build_object('id', k.id, 'ad', k.karnedeki_ad, 'sinif', k.karnedeki_sinif, 'sablon_id', k.sablon_id,
            'yayin', k.yayin, 'deneme', k.ad, 'tarih', k.tarih, 'okunan', k.okunan, 'dersler', k.dersler, 'kazanimlar', k.kazanimlar, 'toplam', k.toplam_net,
            'kisi', k.ogrenci_id, 'neden', k.neden, 'adaylar', k.adaylar, 'boyle', k.karnede_boyle, 'cozuldu', k.cozuldu, 'sorun', k.sorun, 'durum', k.durum)
            order by k.sira), '[]')
          from public.karne k where k.dosya_id = f.id and k.durum <> 'vazgecildi' and (k.ogrenci_id is null or k.ogrenci_id in (select gizli.yonettigim()))),
        'kayitlar', (select coalesce(jsonb_agg(jsonb_build_object('an', y.kaydedildi_at, 'karneler',
            (select jsonb_agg(k.id) from public.karne k where k.kayit_id = y.id and k.dosya_id = f.id)) order by y.kaydedildi_at), '[]')
          from public.karne_kaydi y where y.geri_alindi_at is null and exists (select 1 from public.karne k where k.kayit_id = y.id and k.dosya_id = f.id)))
      from public.karne_dosyasi f where f.id = v_dosya),
    'baglar', gizli.karne_baglari(v_dosya),
    'notlar', (
      select coalesce(jsonb_agg(jsonb_build_object('id', n.id, 'ogrenci', n.ogrenci_id, 'ad', concat_ws(' ', h.ad, h.soyad), 'tur', n.tur, 'deneme', n.deneme_id,
        'deneme_ad', n.deneme_ad, 'ders', n.ders, 'konu', n.konu, 'neden', n.neden) order by n.an desc, n.id), '[]')
      from (
        select 'i-' || i.id as id, i.ogrenci_id, 'itiraz' as tur, d.id as deneme_id, d.ad as deneme_ad, s.ad as ders, null as konu, i.tur as neden, i.acildi_at as an
        from public.deneme_itirazi i join public.deneme d on d.id = i.deneme_id left join public.ders s on s.id = i.ders_id
        where i.kapandi_at is null and d.silindi_at is null
        union all
        select 'b-' || k.id, k.ogrenci_id, 'boyle', d.id, d.ad, null, null, null, k.kaydedildi_at
        from public.karne k join public.deneme d on d.id = k.deneme_id
        where k.durum = 'kaydedildi' and k.karnede_boyle and k.yukleyen_id = k.ogrenci_id and d.silindi_at is null
        union all
        select 'k-' || d.id || '-' || s.id, d.ogrenci_id, 'bilinmeyen', d.id, d.ad, s.ad, null, null, d.girildi_at
        from public.deneme_secimi e join public.deneme d on d.id = e.deneme_id join public.ders s on s.id = any (e.bilinmeyen) where d.silindi_at is null
        union all
        select 's-' || d.id || '-' || extract(epoch from d.silindi_at)::bigint, d.ogrenci_id, 'silindi', d.id, d.ad, null, null, null, d.silindi_at
        from public.deneme d where d.silindi_at is not null and exists (select 1 from public.deneme_ders x where x.deneme_id = d.id)
        union all
        select 'd-' || i.ogrenci_id || '-' || i.konu_id, i.ogrenci_id, 'islendi', null, null, null, k.ad, null, i.an
        from public.islenen_konu i join public.konu k on k.id = i.konu_id
      ) n join public.hesap h on h.id = n.ogrenci_id
      where n.ogrenci_id in (select gizli.yonettigim())
        and (n.tur = 'itiraz' or (n.an > now() - interval '30 days'
          and not exists (select 1 from gizli.deneme_notu_bakildi b where b.koc_id = auth.uid() and b.not_id = n.id))))
  );
end $$;

-- ---------------------------------------------------------------- öğrenci

-- Öğrenci kontrol ettiği karneyi kaydeder. p_dersler: [{ders_id, yanlis, bos}]. Aynı iş ikinci kez gelirse bir şey değişmez.
create function public.karnemi_kaydet(p_id uuid, p_yayin text, p_ad text, p_tarih date, p_dersler jsonb, p_boyle boolean default false) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_ben uuid := gizli.ben_ogrenci();
  k public.karne;
  v_sorun text;
  v_deneme uuid;
begin
  perform gizli.yetki(v_ben is not null);
  if exists (select 1 from public.karne x where x.ogrenci_id = v_ben and x.yeni_id = p_id and x.durum = 'kaydedildi') then
    return;
  end if;
  select * into k from public.karne x where x.ogrenci_id = v_ben and x.yukleyen_id = v_ben and x.durum = 'bekliyor' and x.dosya_id is not null
  order by x.id limit 1 for update;
  if k.id is null then
    raise exception 'Karnen artık burada değil, yeniden yükle';
  end if;
  if coalesce(length(p_ad), 0) not between 1 and 120 or coalesce(length(p_yayin), 0) not between 1 and 120 or p_ad || p_yayin ~ '[0-9]{11}' then
    raise exception 'Yayın ve deneme adını yaz';
  end if;
  if p_tarih is null or p_tarih > gizli.bugun() or p_tarih < date '2024-01-01' then
    raise exception 'Deneme tarihi geçersiz';
  end if;
  if exists (select 1 from public.deneme where id = p_id) then
    p_id := null;
  end if;
  update public.karne x set yeni_id = p_id where x.id = k.id;
  v_sorun := public.karne_coz(k.id, p_dersler => gizli.karnedekiyle(k.okunan, p_dersler), p_yayin => p_yayin, p_ad => p_ad, p_tarih => p_tarih, p_karnede_boyle => coalesce(p_boyle, false));
  if v_sorun = 'sayi' then
    raise exception 'Yanlış ve boş sayıları tutmuyor';
  elsif v_sorun is not null then
    raise exception 'Karne kaydedilemedi, elle girebilirsin';
  end if;
  select y.deneme into v_deneme from public.karne_kaydet(array[k.id]) y;
  if v_deneme is null then
    raise exception 'Bu denemenin başka bir karnesi var. Koçuna yaz.';
  end if;
  perform gizli.karne_isaretle(v_deneme);
  perform sunucu.karne_dosyasi_silindi(k.dosya_id);
end $$;

create function public.karnemi_sil() returns void
language sql security definer set search_path = ''
as $$
  select sunucu.karne_dosyasi_silindi(f.id) from public.karne_dosyasi f where f.ogrenci_id = gizli.ben_ogrenci() and f.yukleyen_id = auth.uid()
$$;

-- Yazılan yanlış ve boşun yanına karnedeki doğru ve net konur: karşılaştırma onlarladır.
create function gizli.karnedekiyle(p_okunan jsonb, p_dersler jsonb) returns jsonb
language sql immutable set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object('ders_id', y.ders_id, 'yanlis', y.yanlis, 'bos', y.bos, 'dogru', o.dogru, 'net', o.net)), '[]')
  from jsonb_to_recordset(p_dersler) as y (ders_id uuid, yanlis int, bos int)
  left join jsonb_to_recordset(p_okunan) as o (ders_id uuid, dogru int, net numeric) on o.ders_id = y.ders_id
$$;

-- ---------------------------------------------------------------- koç

create function gizli.karneyi_ayir(k public.karne) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if k.durum = 'kaydedildi' then
    perform public.karne_geri_al(k.id, true);
  end if;
  if k.cozuldu then
    -- Verilen karar kalkar, sorusu yeniden açılır.
    update public.karne set cozuldu = false, dersler = okunan, karnede_boyle = false, yerine_gecsin = false, sorun = null, durum = 'bekliyor',
      ogrenci_id = case when k.neden is null then k.ogrenci_id end where id = k.id;
  else
    update public.karne set ogrenci_id = k.ogrenci_id, durum = 'bekletildi' where id = k.id;
  end if;
end $$;

create function public.karneleri_yaz(p_is jsonb) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_tur text := p_is ->> 'tur';
  v_dosya uuid;
  v_deneme uuid;
  v_kisi uuid;
  v_kazanim uuid;
  v_program text;
  k public.karne;
  d public.deneme;
begin
  perform gizli.yetki(gizli.personel_mi());
  perform 1 from public.hesap where id = auth.uid() for update;
  select f.id into v_dosya from public.karne_dosyasi f where f.yukleyen_id = auth.uid() and f.ogrenci_id is null order by f.yuklendi_at desc limit 1;

  if v_tur in ('kisi', 'sayi', 'iste', 'ayir', 'geriKoy', 'yerine') then
    select * into k from public.karne where id = (p_is ->> 'sayfa')::uuid and dosya_id = v_dosya for update;
    if k.id is null or k.id not in (select gizli.karnelerim()) then
      raise exception 'Bu karne artık listende değil';
    end if;
    if v_tur <> 'ayir' and k.durum not in ('bekliyor', 'bekletildi', 'istendi') then
      raise exception 'Bu karne kaydedilmiş';
    end if;
  end if;

  case v_tur
    when 'kisi' then
      v_kisi := (p_is ->> 'kisi')::uuid;
      if exists (select 1 from public.karne x where x.dosya_id = v_dosya and x.id <> k.id and x.ogrenci_id = v_kisi and x.durum not in ('bekletildi', 'vazgecildi')) then
        raise exception 'Bu öğrenci için dosyada başka bir karne var';
      end if;
      perform public.karne_coz(k.id, v_kisi);
      update public.karne set cozuldu = true where id = k.id;
    when 'sayi' then
      perform public.karne_coz(k.id, p_dersler => gizli.karnedekiyle(k.okunan, p_is -> 'dersler'),
        -- Karneden hiç sayı okunamadıysa karşılaştıracak bir şey yoktur, koçun yazdığı geçer.
        p_karnede_boyle => coalesce((p_is ->> 'boyle')::boolean, false) or not exists (
          select 1 from jsonb_to_recordset(k.okunan) as x (dogru int, net numeric) where x.dogru is not null or x.net is not null));
      update public.karne set cozuldu = true where id = k.id;
    when 'iste' then
      perform public.karne_beklet(k.id, 'istendi');
    when 'yerine' then
      perform public.karne_coz(k.id, p_yerine_gecsin => true);
      update public.karne set cozuldu = true where id = k.id;
    when 'ayir' then
      perform gizli.karneyi_ayir(k);
    when 'geriKoy' then
      update public.karne set durum = 'bekliyor' where id = k.id;
    when 'bilgi' then
      if coalesce(length(p_is ->> 'ad'), 0) not between 1 and 120 or coalesce(length(p_is ->> 'yayin'), 0) not between 1 and 120
        or (p_is ->> 'ad') || (p_is ->> 'yayin') ~ '[0-9]{11}' then
        raise exception 'Yayın ve deneme adını yaz';
      end if;
      if coalesce((p_is ->> 'tarih')::date not between date '2024-01-01' and gizli.bugun(), true) then
        raise exception 'Deneme tarihi geçersiz';
      end if;
      update public.karne set yayin = p_is ->> 'yayin', ad = p_is ->> 'ad', tarih = (p_is ->> 'tarih')::date, sorun = null
      where dosya_id = v_dosya and durum in ('bekliyor', 'bekletildi', 'istendi') and id in (select gizli.karnelerim());
    when 'kazanim' then
      -- Yalnız kendi yüklediği karnede geçen cümle. Başka koçun kurduğu bağ değişmez.
      perform gizli.yetki(exists (
        select 1 from public.karne x cross join lateral jsonb_to_recordset(x.kazanimlar) as y (ders_id uuid, cumle text)
        where x.dosya_id = v_dosya and gizli.sade(x.yayin) = gizli.sade(p_is ->> 'yayin') and y.ders_id = (p_is ->> 'ders_id')::uuid and gizli.sade(y.cumle) = gizli.sade(p_is ->> 'cumle')));
      select program into v_program from public.konu where id = (p_is ->> 'konu_id')::uuid;
      v_kazanim := gizli.kazanim_bul(p_is ->> 'yayin', (p_is ->> 'ders_id')::uuid, p_is ->> 'cumle', v_program);
      if p_is ->> 'konu_id' is not null and not exists (
        select 1 from public.konu where id = (p_is ->> 'konu_id')::uuid and ders_id = (p_is ->> 'ders_id')::uuid and onay_at is not null) then
        raise exception 'Konu bu dersin onaylı konusu değil';
      end if;
      update public.kazanim set konu_id = (p_is ->> 'konu_id')::uuid, baglanmasin = p_is ->> 'konu_id' is null, baglayan_id = auth.uid()
      where id = v_kazanim and (baglayan_id is null or baglayan_id = auth.uid() or gizli.yonetici_mi());
      if not found then
        raise exception 'Bu kazanımı başka bir koç bağladı';
      end if;
      -- Seçilmiş 3 konu değişmez, yalnız işaretler yenilenir.
      perform gizli.karne_isaretle(dk.deneme_id) from public.deneme_kazanimi dk join public.deneme e on e.id = dk.deneme_id
      where dk.kazanim_id = v_kazanim and dk.ogrenci_id in (select gizli.yonettigim()) and e.silindi_at is null and e.itiraz_at is null;
    when 'kaydet' then
      if not exists (select 1 from public.karne x where x.dosya_id = v_dosya and x.durum = 'bekliyor' and x.sorun is null) then
        raise exception 'Kaydedilecek karne kalmadı';
      end if;
      for v_deneme in
        select y.deneme from public.karne_kaydet(array(select x.id from public.karne x where x.dosya_id = v_dosya and x.durum = 'bekliyor' and x.sorun is null)) y
      loop
        perform gizli.karne_isaretle(v_deneme);
      end loop;
    when 'sonKaydiGeri' then
      perform public.karne_kaydini_geri_al();
      -- Karneler koçun listesinde kaydedilmeye hazır durur.
      update public.karne set durum = 'bekliyor' where dosya_id = v_dosya and durum = 'geri_alindi';
    when 'kapat' then
      perform sunucu.karne_dosyasi_silindi(v_dosya);
    when 'itiraz' then
      select * into d from public.deneme where id = (p_is ->> 'deneme')::uuid for update;
      perform gizli.yetki(d.ogrenci_id in (select gizli.yonettigim()));
      if p_is ->> 'karar' = 'kaldir' then
        select * into k from public.karne where deneme_id = d.id and durum = 'kaydedildi' order by kaydedildi_at desc limit 1;
        if k.id is null then
          raise exception 'Bu denemenin karnesi yok';
        elsif k.dosya_id = v_dosya then
          perform gizli.karneyi_ayir(k);
        else
          perform public.karne_geri_al(k.id);
        end if;
      else
        if p_is ->> 'karar' = 'duzelt' then
          if exists (
            select 1 from jsonb_to_recordset(p_is -> 'dersler') as y (ders_id uuid, yanlis int, bos int)
            left join public.sinav_sablonu_ders sd on sd.sablon_id = d.sablon_id and sd.ders_id = y.ders_id
            where coalesce(y.yanlis < 0 or y.bos < 0 or y.yanlis + y.bos > sd.soru_sayisi, true)
          ) then
            raise exception 'Yanlış ve boş sayıları tutmuyor';
          end if;
          update public.deneme_ders x set yanlis = y.yanlis, bos = y.bos, dogru = sd.soru_sayisi - y.yanlis - y.bos
          from jsonb_to_recordset(p_is -> 'dersler') as y (ders_id uuid, yanlis int, bos int)
          join public.sinav_sablonu_ders sd on sd.sablon_id = d.sablon_id and sd.ders_id = y.ders_id
          where x.deneme_id = d.id and x.ders_id = y.ders_id;
        end if;
        perform public.itiraz_sonuclandir(d.id, case when p_is ->> 'karar' = 'duzelt' then 'duzeltildi' else 'dogru' end);
        -- Konusunu seçmediyse öğrenciye yeniden "karnen geldi" denir.
        update public.karne set ogrenci_bakti_at = null where deneme_id = d.id and durum = 'kaydedildi'
          and not exists (select 1 from public.deneme_secimi e where e.deneme_id = d.id and e.secildi_at is not null);
      end if;
    when 'not' then
      insert into gizli.deneme_notu_bakildi (koc_id, not_id) values (auth.uid(), p_is ->> 'id') on conflict do nothing;
    else
      raise exception 'Bu iş tanınmadı';
  end case;
end $$;

-- ---------------------------------------------------------------- her gün

create or replace function sunucu.yonetim_gunluk() returns void
language plpgsql set search_path = ''
as $$
declare r record;
begin
  for r in select hesap_id, neden from gizli.hesap_kapanisi where kapandi is null and kapanacak <= gizli.bugun() loop
    perform gizli.hesabi_kapat(r.hesap_id, r.neden);
  end loop;
  delete from gizli.bilgi_istegi where geldi <= gizli.bugun() - 90;
  delete from public.paket where atildi <= gizli.bugun() - 30;
  perform sunucu.karne_dosyasi_silindi(f) from sunucu.silinecek_karne_dosyalari() f;
  perform sunucu.silinen_denemeleri_temizle();
  perform gizli.sabit_uret();
  perform sunucu.ozetleri_dondur();
  delete from gizli.deneme_notu_bakildi where an < now() - interval '60 days';
end $$;

-- ---------------------------------------------------------------- izinler

revoke all on gizli.deneme_notu_bakildi from public, anon, authenticated;
grant all on gizli.deneme_notu_bakildi to service_role;
revoke execute on function
  public.karne_yukle(text, jsonb), public.karnem(), public.karne_haberi(), public.karneleri_oku(),
  public.karnemi_kaydet(uuid, text, text, date, jsonb, boolean), public.karnemi_sil(), public.karneleri_yaz(jsonb),
  gizli.karne_isaretle(uuid), gizli.karne_baglari(uuid), gizli.karnedekiyle(jsonb, jsonb), gizli.karneyi_ayir(public.karne)
from public, anon, authenticated;
grant execute on function
  public.karne_yukle(text, jsonb), public.karnem(), public.karne_haberi(), public.karneleri_oku(),
  public.karnemi_kaydet(uuid, text, text, date, jsonb, boolean), public.karnemi_sil(), public.karneleri_yaz(jsonb)
to authenticated, service_role;

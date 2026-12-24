-- Bütün tablolar x bütün kişiler. Yeni bir tablo eklenip buraya yazılmazsa test kalır.
-- Sütunlar: öğrenci, veli, koç, yönetici. + görür (yalnız kendi öğrencisininkini), - hiçbir satır görmez.

create table test.tablo (ad text primary key, ogrenci boolean, veli boolean, koc boolean, yonetici boolean);
grant select on test.tablo to authenticated, anon;
insert into test.tablo
select split_part(s, ' ', 1), substr(h, 1, 1) = '+', substr(h, 2, 1) = '+', substr(h, 3, 1) = '+', substr(h, 4, 1) = '+'
from (select s, split_part(s, ' ', 2) as h from unnest(array[
  'hesap ++++', 'giris_bilgisi ++++', 'iletisim --++', 'ogrenci ++++', 'veli_ogrenci ++++', 'arama_istegi ---+',
  'metin ++++', 'riza ++++', 'veri_talebi +-++', 'ayar ++++', 'islem_kaydi ---+',
  'ders ++++', 'konu ++++', 'konu_esleme --++', 'sinav_sablonu ++++', 'sinav_sablonu_ders ++++',
  'kitap +-++', 'kitap_test +-++', 'kamp +-++', 'kamp_video +-++',
  'devir_notu --++', 'paket ---+', 'paket_fiyati ---+', 'kayit_paketi ---+',
  'baslangic_yaniti +-++', 'koc_aciklamasi ++++', 'ogrenci_gunu +-++', 'hafta_yaniti +-++', 'dershane_dersi +-++', 'konu_takvimi +-++', 'ogrenci_kitap +-++', 'ogrenci_kamp +-++', 'ogrenci_kamp_videosu +-++',
  'video_ilerleme +-++', 'haftalik_program +-++', 'program_taslagi --++', 'gorev +-++', 'gorev_isareti +-++',
  'deneme ++++', 'deneme_ders ++++', 'deneme_eksigi ++++', 'deneme_secimi +-++', 'islenen_konu +-++', 'deneme_yanlis_nedeni +-++', 'deneme_neti ++++',
  'yazisma +++-', 'mesaj +++-', 'konusma_istegi +-+-',
  'uygun_saat ----', 'randevu ----', 'gorusme_notu ----', 'gorusme_odasi --+-', 'randevu_bekleyen ----', 'koc_izni ++++',
  'deneme_duzeltmesi ++++', 'deneme_kazanimi +-++', 'kazanim +-++', 'deneme_itirazi +-++', 'karne_dosyasi +-++', 'karne +-++', 'karne_kaydi --++',
  'tatil ++++', 'mesaj_eki +-+-', 'duyuru +++-', 'duyuru_alici +++-',
  'kitap_notu +-++', 'test_plani +-++', 'ogrenci_testi +-++', 'bekleyen_test +-++',
  'yoklama +---', 'yoklama_karari ----', 'yoklama_goruntuleme ---+', 'koc_notu --+-', 'takip --+-'
]) s) x;

select test.sonuc('her tablo bu listede', count(*) = 0, string_agg(c.relname, ', '))
from pg_class c where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'v', 'm', 'p', 'f')
  and c.relname not in (select ad from test.tablo);

-- Boşa geçmesin: öğrenciye bağlı her tabloda iki ayrı koçun öğrencisi için satır var.
create function test.sahip_sayisi(p text) returns int language plpgsql as $$
declare n int;
begin
  execute format('select count(distinct test.sahibi(%L, to_jsonb(t))) from public.%I t', p, p) into n;
  return n;
end $$;
select test.sonuc('örnek veri dolu: ' || ad, test.sahip_sayisi(ad) = 4, test.sahip_sayisi(ad)::text)
from test.tablo where ad not in ('metin', 'ayar', 'islem_kaydi', 'ders', 'konu', 'konu_esleme', 'sinav_sablonu',
  'sinav_sablonu_ders', 'kitap', 'kitap_test', 'kamp', 'kamp_video', 'paket', 'paket_fiyati', 'uygun_saat', 'gorusme_odasi', 'randevu_bekleyen', 'koc_izni',
  'kazanim', 'karne_kaydi', 'tatil', 'duyuru') order by 1;

-- Bir kişi, bir tablo: gördüğü, değiştirebildiği ve silebildiği satırlar yalnız kendi öğrencisinin mi?
create function test.tara(p_kisi text, p_rol text) returns setof text language plpgsql as $$
declare
  t record; n int; yabanci int; v_sutun text; v_sutunlar text; v_ornek jsonb;
begin
  for t in select * from test.tablo order by ad loop
    begin
      execute format('select count(*), count(*) filter (where test.sahibi(%L, to_jsonb(t)) is not null
        and not test.erisir(%L, test.sahibi(%L, to_jsonb(t)))) from public.%I t', t.ad, p_kisi, t.ad, t.ad) into n, yabanci;
    exception when insufficient_privilege then n := 0; yabanci := 0;
    end;
    return next test.sonuc(p_kisi || ' okur: ' || t.ad, yabanci = 0
      and (n > 0) = case p_rol when 'ogrenci' then t.ogrenci when 'veli' then t.veli when 'koc' then t.koc when 'yonetici' then t.yonetici else false end,
      n || ' satır, ' || yabanci || ' yabancı');

    continue when t.ad = 'deneme_neti';
    -- Değiştirme
    select a.attname into v_sutun from pg_attribute a
    where a.attrelid = ('public.' || t.ad)::regclass and a.attnum > 0 and not a.attisdropped
      and has_column_privilege(a.attrelid, a.attnum, 'update') limit 1;
    yabanci := 0;
    if v_sutun is not null then
      begin
        execute format('with u as (update public.%I t set %I = %I returning test.sahibi(%L, to_jsonb(t)) as s) select count(*) filter (where s is not null and not test.erisir(%L, s)) from u',
          t.ad, v_sutun, v_sutun, t.ad, p_kisi) into yabanci;
        raise exception using errcode = 'TT001';
      exception when insufficient_privilege or raise_exception or sqlstate 'TT001' then null;
      end;
    end if;
    return next test.sonuc(p_kisi || ' başkasınınkini değiştiremez: ' || t.ad, yabanci = 0, yabanci || ' satır');
    v_sutun := null;

    -- Silme
    yabanci := 0;
    begin
      execute format('with u as (delete from public.%I t returning test.sahibi(%L, to_jsonb(t)) as s) select count(*) filter (where s is not null and not test.erisir(%L, s)) from u',
        t.ad, t.ad, p_kisi) into yabanci;
      raise exception using errcode = 'TT001';
    exception when insufficient_privilege or foreign_key_violation or sqlstate 'TT001' then null;
    end;
    return next test.sonuc(p_kisi || ' başkasınınkini silemez: ' || t.ad, yabanci = 0, yabanci || ' satır');

    -- Ekleme: başka öğrencinin var olan satırının kopyası. Yetki hatası, tekillik hatasından önce gelir;
    -- tekillik hatası görülürse satır kuralı geçilmiş demektir ve test kalır.
    select string_agg(quote_ident(a.attname), ', ') into v_sutunlar from pg_attribute a
    where a.attrelid = ('public.' || t.ad)::regclass and a.attnum > 0 and not a.attisdropped
      and has_column_privilege(a.attrelid, a.attnum, 'insert');
    v_ornek := test.yabanci_satir(t.ad, p_kisi);
    if v_sutunlar is not null and v_ornek is not null then
      return next test.ret(p_kisi || ' başkasına ekleyemez: ' || t.ad,
        format('insert into public.%I (%s) select %s from jsonb_populate_record(null::public.%I, %L)', t.ad, v_sutunlar, v_sutunlar, t.ad, v_ornek));
    end if;
  end loop;
end $$;
create function test.yabanci_satir(p_tablo text, p_kisi text) returns jsonb language plpgsql security definer as $$
declare r jsonb;
begin
  execute format('select to_jsonb(t) from public.%I t where test.sahibi(%L, to_jsonb(t)) is not null
    and not test.erisir(%L, test.sahibi(%L, to_jsonb(t))) limit 1', p_tablo, p_tablo, p_kisi, p_tablo) into r;
  return r;
end $$;

-- Veli yalnız mesaj yazar, talep açar; başka hiçbir satırı değiştiremez, silemez.
create function test.veli_yazamaz() returns setof text language plpgsql as $$
declare t record; v_sutun text;
begin
  for t in select ad from test.tablo where ad not in ('mesaj', 'deneme_neti') order by ad loop
    select a.attname into v_sutun from pg_attribute a where a.attrelid = ('public.' || t.ad)::regclass and a.attnum > 0
      and not a.attisdropped and has_column_privilege(a.attrelid, a.attnum, 'update') limit 1;
    if v_sutun is not null then
      return next test.ret('veli değiştiremez: ' || t.ad, format('update public.%I set %I = %I', t.ad, v_sutun, v_sutun));
    end if;
    return next test.ret('veli silemez: ' || t.ad, format('delete from public.%I', t.ad));
    v_sutun := null;
  end loop;
end $$;
grant execute on all functions in schema test to anon, authenticated;

select test.ol('elif');     select test.tara('elif', 'ogrenci');
select test.ol('toprak');   select test.tara('toprak', 'ogrenci');
select test.ol('sevgi');    select test.tara('sevgi', 'veli');
select test.ol('hakan');    select test.tara('hakan', 'veli');
select test.ol('deniz');    select test.tara('deniz', 'koc');
select test.ol('mine');     select test.tara('mine', 'koc');
select test.ol('yonetici'); select test.tara('yonetici', 'yonetici');
select test.ol('anon');     select test.tara('anon', 'anon');

select test.ol('sevgi');
select test.veli_yazamaz();

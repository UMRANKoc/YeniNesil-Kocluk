-- Bütün kişiler ve kayıtlar uydurmadır.
--
-- Deniz Hoca: Elif Naz (velileri Sevgi ve Murat) ve Kerem (velisi Nur)
-- Mine Hoca : Toprak (velisi Hakan), Irmak (18 yaşını doldurmuş, velisi Sema izin almamış)
-- Her tabloda en az iki koçun öğrencisi için satır vardır; "başkasını göremiyor" testi boşa geçmesin.

create schema test;
grant usage on schema test to anon, authenticated;

create table test.kisi (ad text primary key, id uuid not null default gen_random_uuid(), rol text not null);
insert into test.kisi (ad, rol) values
  ('elif', 'ogrenci'), ('kerem', 'ogrenci'), ('toprak', 'ogrenci'), ('irmak', 'ogrenci'),
  ('sevgi', 'veli'), ('murat', 'veli'), ('nur', 'veli'), ('hakan', 'veli'), ('sema', 'veli'),
  ('deniz', 'koc'), ('mine', 'koc'), ('yonetici', 'yonetici');

-- Kimin hangi öğrenciye ulaşması gerektiği. Kurallardan bağımsız, elle yazılmıştır.
create table test.erisim (kisi text, ogrenci text);
insert into test.erisim values
  ('elif', 'elif'), ('kerem', 'kerem'), ('toprak', 'toprak'), ('irmak', 'irmak'),
  ('sevgi', 'elif'), ('murat', 'elif'), ('nur', 'kerem'), ('hakan', 'toprak'),
  ('deniz', 'elif'), ('deniz', 'kerem'), ('mine', 'toprak'), ('mine', 'irmak'),
  ('yonetici', 'elif'), ('yonetici', 'kerem'), ('yonetici', 'toprak'), ('yonetici', 'irmak');

create function test.k(p text) returns uuid language sql stable security definer
as $$ select id from test.kisi where ad = p $$;

insert into auth.users (id, email) select id, id || '@ornek.invalid' from test.kisi;

insert into public.hesap (id, rol, ad, durum) values (test.k('yonetici'), 'yonetici', 'Yönetici', 'acik');
do $$
declare o text;
begin
  perform sunucu.hesap_ac(test.k('yonetici'), test.k('deniz'), 'koc', 'Deniz', 'Hoca');
  perform sunucu.hesap_ac(test.k('yonetici'), test.k('mine'), 'koc', 'Mine', 'Hoca');
  update public.hesap set durum = 'acik' where rol = 'koc';
  perform sunucu.hesap_ac(test.k('deniz'), test.k('elif'), 'ogrenci', 'Elif Naz', 'Nalbant', '{"sinav":"LGS","sinav_yili":2027,"sinif":"8","sube":"A","program":"2018"}');
  perform sunucu.hesap_ac(test.k('deniz'), test.k('kerem'), 'ogrenci', 'Kerem', 'Akın', '{"sinav":"LGS","sinav_yili":2027,"sinif":"8","program":"2018"}');
  perform sunucu.hesap_ac(test.k('mine'), test.k('toprak'), 'ogrenci', 'Toprak', 'Işık', '{"sinav":"YKS","sinav_yili":2027,"sinif":"12","program":"2018","alan":"sayisal"}');
  perform sunucu.hesap_ac(test.k('yonetici'), test.k('irmak'), 'ogrenci', 'Irmak', 'Demir', jsonb_build_object('koc_id', test.k('mine'),
    'sinav', 'YKS', 'sinav_yili', 2027, 'sinif', 'mezun', 'program', '2018', 'veli_onayi_gerekli', false));
  perform sunucu.hesap_ac(test.k('deniz'), test.k('sevgi'), 'veli', 'Sevgi', 'Nalbant', jsonb_build_object('ogrenci_id', test.k('elif')));
  perform sunucu.hesap_ac(test.k('deniz'), test.k('murat'), 'veli', 'Murat', 'Nalbant', jsonb_build_object('ogrenci_id', test.k('elif')));
  perform sunucu.hesap_ac(test.k('deniz'), test.k('nur'), 'veli', 'Nur', 'Akın', jsonb_build_object('ogrenci_id', test.k('kerem')));
  perform sunucu.hesap_ac(test.k('mine'), test.k('hakan'), 'veli', 'Hakan', 'Işık', jsonb_build_object('ogrenci_id', test.k('toprak')));
  perform sunucu.hesap_ac(test.k('mine'), test.k('sema'), 'veli', 'Sema', 'Demir', jsonb_build_object('ogrenci_id', test.k('irmak')));
end $$;
insert into public.giris_bilgisi values (test.k('yonetici'), 'yonetici.yonetici');

insert into public.metin (tur, surum, govde, yayin_at) values
  ('hesap_acma', 1, 'Örnek metin', now()), ('yoklama', 1, 'Örnek metin', now()), ('hesap_acma', 2, 'Taslak', null);
insert into public.riza (ogrenci_id, veren_id, metin_id, tur)
select vo.ogrenci_id, min(vo.veli_id::text)::uuid, m.id, m.tur
from public.veli_ogrenci vo, public.metin m where m.yayin_at is not null group by vo.ogrenci_id, m.id, m.tur;
update public.hesap set durum = 'acik';
update public.ogrenci set koc_onayi_at = now();

insert into public.iletisim (hesap_id, telefon) select id, '+90500000000' || (row_number() over ()) % 10 from test.kisi;
update public.iletisim set dogrulandi_at = now() where hesap_id = test.k('sevgi');
insert into public.arama_istegi (hesap_id, tur) select id, 'istemedi' from test.kisi where rol = 'ogrenci';
insert into public.ders (sinav, ad, sira) values ('LGS', 'Matematik', 1), ('LGS', 'Türkçe', 2), ('YKS', 'Matematik', 1);
insert into public.konu (ders_id, program, sinif, ad, onaylayan, onay_at)
select id, '2018', case sinav when 'LGS' then '8' else '12' end, 'Onaylı konu', 'Örnek Öğretmen', now() from public.ders;
insert into public.konu (ders_id, program, sinif, ad) select id, '2018', '8', 'Onaysız konu' from public.ders limit 1;
insert into public.konu_esleme select id, null, 'kalkti' from public.konu limit 1;
insert into public.sinav_sablonu (ad, sinav, yil, yanlis_goturen, yayinda) values
  ('LGS 2027', 'LGS', 2027, 3, true), ('TYT 2027', 'YKS', 2027, 4, true), ('LGS 2028', 'LGS', 2028, 3, false);
insert into public.sinav_sablonu_ders (sablon_id, ders_id, soru_sayisi)
select s.id, d.id, 20 from public.sinav_sablonu s join public.ders d on d.sinav = s.sinav;
insert into public.kitap (ders_id, ad, yayinevi, basim_yili, sinif, program, ekleyen_id)
select id, 'Örnek Soru Bankası', 'Örnek Yayın', 2026, '8', '2018', test.k('deniz') from public.ders;
insert into public.kitap_test (kitap_id, sira, ad, soru_sayisi) select id, 1, 'Test 1', 12 from public.kitap;
insert into public.kamp (ad, ekleyen_id) values ('Deniz kampı', test.k('deniz')), ('Mine kampı', test.k('mine'));
insert into public.kamp_video (kamp_id, sira, baslik, youtube_id, sure_sn) select id, 1, 'Örnek video', 'abcdefghijk', 1020 from public.kamp;
insert into public.tatil values ('2027-01-01', 'Yılbaşı');
update public.ayar set deger = 'true' where anahtar = 'karne_yukleme_acik';
insert into public.paket (ad, sure_ay, gorusme_sayisi, dahil, iade, sira, yayin, gorunurluk) values
  ('Kapalı', 1, 4, '{Haftalık program}', 'Örnek koşul', 1, true, 'kapali'), ('Bağlantılı', 5, 20, '{Haftalık program}', 'Örnek koşul', 2, true, 'baglanti'), ('Açık', 1, 4, '{Haftalık program}', 'Örnek koşul', 3, true, 'acik');
insert into public.paket_fiyati (paket_id, tutar_kurus) select id, 100000 from public.paket;

-- Her öğrenciye aynı kayıtlar.
do $$
declare
  o record;
  v_hafta date := date_trunc('week', gizli.bugun())::date;
  v_ders uuid; v_konu uuid; v_prog uuid; v_gorev uuid; v_deneme uuid; v_yazisma uuid; v_randevu uuid; v_yoklama uuid; v_kamp uuid;
  v_kitap uuid; v_test uuid; v_kazanim uuid; v_dosya uuid; v_mesaj uuid; v_duyuru uuid;
begin
  for o in select x.id, x.koc_id, x.sinav, (select vo.veli_id from public.veli_ogrenci vo where vo.ogrenci_id = x.id order by vo.veli_id limit 1) as veli_id
    from public.ogrenci x loop
    select d.id into v_ders from public.ders d where d.sinav = o.sinav order by d.sira limit 1;
    select k.id into v_konu from public.konu k where k.ders_id = v_ders and k.onay_at is not null;
    select k.id into v_kamp from public.kamp k where k.ekleyen_id = o.koc_id;

    insert into public.baslangic_yaniti (ogrenci_id, bitti) values (o.id, true);
    insert into public.koc_aciklamasi (ogrenci_id, koc_id, govde, veliye_acik_at) values
      (o.id, o.koc_id, 'Eski açıklama', now() - interval '1 day'), (o.id, o.koc_id, 'Yeni açıklama', now() + interval '3 hours');
    insert into public.ogrenci_gunu (ogrenci_id, gun, secim, ogrenci_secimi, yazan) values (o.id, v_hafta - 14, 'az', 'az', 'ogrenci');
    insert into public.hafta_yaniti (ogrenci_id, hafta_basi, yanit) values (o.id, v_hafta - 14, 'boyle');
    insert into public.dershane_dersi (ogrenci_id, gun, ders_id) values (o.id, 2, v_ders);
    insert into public.konu_takvimi values (o.id, v_hafta, v_konu);
    insert into public.islenen_konu (ogrenci_id, konu_id) values (o.id, v_konu);
    insert into public.ogrenci_kitap (ogrenci_id, yazilan_ad) values (o.id, 'Elimdeki kitap');
    insert into public.ogrenci_kamp (ogrenci_id, kamp_id, ders_id, ad, basla, ilk, en_gec, bitis, gosterildi_at)
    values (o.id, v_kamp, v_ders, 'Örnek kamp', v_hafta - 7, v_hafta + 7, v_hafta + 14, v_hafta + 9, now());
    insert into public.ogrenci_kamp_videosu (ogrenci_kamp_id, ogrenci_id, video_id, konu_id, no, sira)
    select k.id, o.id, v.id, v_konu, 1, 1 from public.ogrenci_kamp k join public.kamp_video v on v.kamp_id = k.kamp_id where k.ogrenci_id = o.id;
    insert into public.video_ilerleme (ogrenci_id, video_id, izlenen_yuzde) select o.id, v.id, 40 from public.kamp_video v where v.kamp_id = v_kamp;

    -- Geçen hafta gönderilmiş, bu hafta gönderilmiş, gelecek hafta taslak.
    for i in -1..1 loop
      insert into public.haftalik_program (ogrenci_id, hafta_basi, aciklama, aciklama_at)
      values (o.id, v_hafta + 7 * i, 'Açıklama', now() - interval '1 day') returning id into v_prog;
      for g in 0..2 loop
        insert into public.gorev (program_id, ogrenci_id, gun, tur, ders_id, konu_id, baslik, soru_sayisi, sure_dk, neden)
        values (v_prog, o.id, v_hafta + 7 * i + g, 'test', v_ders, v_konu, 'Örnek görev', 12, 25, 'Son denemede eksik çıktı') returning id into v_gorev;
        if i = -1 and g < 2 then
          insert into public.gorev_isareti (gorev_id, ogrenci_id, durum, neden) values
            (v_gorev, o.id, case g when 0 then 'yapildi' else 'yapilmadi' end, case g when 1 then 'isteksizdim' end);
        end if;
      end loop;
      update public.haftalik_program set gonderildi_at = now() - interval '1 day' where id = v_prog and i < 1;
    end loop;

    insert into public.program_taslagi (ogrenci_id, hafta_basi, taslak) values (o.id, v_hafta + 7, '{}');

    -- İlk deneme veliye açık, ikincisi daha 24 saatini doldurmadı.
    for i in 1..2 loop
      insert into public.deneme (ogrenci_id, sablon_id, ad, tarih, giren_id, veliye_acik_at)
      select o.id, s.id, case i when 1 then 'Eski deneme' else 'Yeni deneme' end, gizli.bugun() - 2 + i, o.id,
        now() + (case i when 1 then '-1 day' else '20 hours' end)::interval
      from public.sinav_sablonu s where s.sinav = o.sinav and s.yayinda returning id into v_deneme;
      insert into public.deneme_ders values (v_deneme, o.id, v_ders, 14, 3, 3);
      insert into public.deneme_eksigi (deneme_id, ogrenci_id, konu_id, programa) values (v_deneme, o.id, v_konu, true);
      insert into public.deneme_secimi (deneme_id, ogrenci_id, secildi_at) values (v_deneme, o.id, now());
      insert into public.deneme_yanlis_nedeni values (v_deneme, o.id, v_konu, 'kaygi');
    end loop;

    -- Eski denemede düzeltme izi, kapanmış itiraz, kazanım ve öğrencinin kendi yüklediği karne.
    select d.id into v_deneme from public.deneme d where d.ogrenci_id = o.id and d.ad = 'Eski deneme';
    insert into public.kazanim (yayin, ders_id, cumle, konu_id) values ('Örnek Yayın', v_ders, 'Kazanım ' || translate(o.id::text, '0123456789', 'ghijklmnop'), v_konu) returning id into v_kazanim;
    insert into public.deneme_kazanimi values (v_deneme, o.id, v_kazanim, 1, 1);
    insert into public.deneme_duzeltmesi (deneme_id, ogrenci_id, alan, ders_id, eski, yeni, veli_gorur) values
      (v_deneme, o.id, 'net', v_ders, '12.00', '13.00', true), (v_deneme, o.id, 'net', v_ders, '11.00', '12.00', false);
    insert into public.deneme_itirazi (deneme_id, ogrenci_id, tur, kapandi_at, sonuc) values (v_deneme, o.id, 'sayi_yanlis', now(), 'dogru');
    insert into public.karne_dosyasi (yukleyen_id, ogrenci_id) values (o.id, o.id) returning id into v_dosya;
    insert into public.karne (dosya_id, yukleyen_id, ogrenci_id) values (v_dosya, o.id, o.id);

    select k.id into v_kitap from public.kitap k where k.ders_id = v_ders;
    select t.id into v_test from public.kitap_test t where t.kitap_id = v_kitap;
    insert into public.ogrenci_kitap (ogrenci_id, kitap_id) values (o.id, v_kitap) returning id into v_kitap;
    update public.ogrenci_kitap set tur = 'ana' where id = v_kitap;
    insert into public.test_plani (ogrenci_id, kitap_test_id, plan, sirada) values (o.id, v_test, true, true);
    insert into public.kitap_notu (ogrenci_id, konu_id, tur) values (o.id, v_konu, 'sor');
    insert into public.ogrenci_testi (ogrenci_id, kitap_test_id, durum, yanlis, bos) values (o.id, v_test, 'yapildi', 2, 1);
    insert into public.bekleyen_test (ogrenci_id, ogrenci_kitap_id, sira, konu, no, soru, yanlis, bos)
    select o.id, ok.id, 1, 'Onaylı konu', 3, 10, 2, 1 from public.ogrenci_kitap ok where ok.ogrenci_id = o.id and ok.yazilan_ad is not null;

    insert into public.duyuru (koc_id, kime, govde) values (o.koc_id, 'veli', 'Cuma tatil') returning id into v_duyuru;
    insert into public.duyuru_alici select v_duyuru, vo.veli_id, o.id from public.veli_ogrenci vo where vo.ogrenci_id = o.id;
    insert into public.duyuru (koc_id, kime, govde) values (o.koc_id, 'ogrenci', 'Cuma tatil') returning id into v_duyuru;
    insert into public.duyuru_alici values (v_duyuru, o.id, o.id);

    insert into public.yazisma (ogrenci_id, koc_id) values (o.id, o.koc_id) returning id into v_yazisma;
    insert into public.mesaj (yazisma_id, gonderen_id, govde) values (v_yazisma, o.id, 'Öğrenciden koça, özel') returning id into v_mesaj;
    insert into public.mesaj_eki (mesaj_id, sira, tur, boyut) values (v_mesaj, 1, 'jpg', 1000);
    insert into public.yazisma (ogrenci_id, koc_id, veli_id)
    select o.id, o.koc_id, vo.veli_id from public.veli_ogrenci vo where vo.ogrenci_id = o.id;
    insert into public.mesaj (yazisma_id, gonderen_id, govde)
    select y.id, y.veli_id, 'Veliden koça' from public.yazisma y where y.ogrenci_id = o.id and y.veli_id is not null;
    insert into public.konusma_istegi (ogrenci_id) values (o.id);

    insert into public.randevu (ogrenci_id, koc_id, veli_id, tur, baslangic, bitis, baglanti)
    select o.id, o.koc_id, v.id, case when v.id is null then 'sabit' else 'veli' end, now() + interval '1 day', now() + interval '1 day 30 minutes', 'https://ornek.invalid/gorusme'
    from (select null::uuid as id union all select vo.veli_id from public.veli_ogrenci vo where vo.ogrenci_id = o.id) v;
    insert into public.gorusme_notu (randevu_id, karar) select r.id, 'Örnek karar' from public.randevu r where r.ogrenci_id = o.id;

    insert into public.yoklama (ogrenci_id, hafta_basi, uyku, stres, odak, motivasyon) values (o.id, v_hafta - 7, 5, 6, 7, 8) returning id into v_yoklama;
    insert into public.yoklama_karari (yoklama_id, karar) values (v_yoklama, 'okundu');
    insert into public.yoklama_goruntuleme (yoklama_id, goren_id) values (v_yoklama, o.koc_id);
    insert into public.yoklama (ogrenci_id, hafta_basi, uyku, stres, odak, motivasyon) values (o.id, v_hafta - 14, 5, 6, 7, 8);
    insert into public.koc_notu (ogrenci_id, koc_id, govde) values (o.id, o.koc_id, 'Koçun özel notu');
    insert into public.takip (ogrenci_id, koc_id, gun, satir, veri, isaret) values (o.id, o.koc_id, gizli.bugun() - 20, 'sessiz-' || o.id || '-eski', '{}', '{"is": "yarin"}');
    insert into public.kayit_paketi (ogrenci_id, paket_id, tutar_kurus, ad, bitis, iade) select o.id, p.id, 100000, p.ad, gizli.bugun() + 20, p.iade from public.paket p order by p.sira limit 1;
    insert into public.devir_notu (ogrenci_id, govde) values (o.id, 'Örnek devir notu');
    insert into public.veri_talebi (ogrenci_id, isteyen_id, tur) values (o.id, o.id, 'indirme');
  end loop;
end $$;
insert into public.gorusme_odasi (koc_id, baglanti, yedek_baglanti) select id, 'https://ornek.invalid/oda', 'https://ornek.invalid/yedek' from test.kisi where rol = 'koc';
insert into public.koc_izni (koc_id, sure, baslangic, bitis) select id, 'bugun', gizli.bugun() - 7, gizli.bugun() - 7 from test.kisi where rol = 'koc';
insert into public.randevu_bekleyen (hesap_id) select id from test.kisi where rol = 'veli';
insert into public.karne_kaydi (koc_id, geri_alindi_at) select id, now() from test.kisi where rol = 'koc';
insert into public.uygun_saat (koc_id, baslangic, bitis)
select k.id, now() + s * interval '1 day', now() + s * interval '1 day' + interval '30 minutes'
from test.kisi k, generate_series(2, 3) s where k.rol = 'koc';

-- ---------------------------------------------------------------- test yardımcıları

-- Bir kişi olarak girilmiş gibi davranır. aal boşsa koç ve yönetici ikinci adımı geçmiştir.
create function test.ol(p text, p_aal text default null, p_an timestamptz default now()) returns void
language plpgsql as $$
declare v_kisi record;
begin
  perform set_config('role', 'postgres', false);
  select * into v_kisi from test.kisi where ad = p;
  perform set_config('request.jwt.claims', case when p = 'anon' then '' else jsonb_build_object(
    'sub', v_kisi.id, 'role', 'authenticated',
    'aal', coalesce(p_aal, case when v_kisi.rol in ('koc', 'yonetici') then 'aal2' else 'aal1' end),
    'amr', jsonb_build_array(jsonb_build_object('method', 'password', 'timestamp', ceil(extract(epoch from p_an))::bigint))
  )::text end, false);
  perform set_config('role', case p when 'anon' then 'anon' else 'authenticated' end, false);
end $$;

create function test.sahne() returns void language sql as $$
  select set_config('role', 'postgres', false), set_config('request.jwt.claims', '', false) $$;

create function test.sonuc(p_ad text, p_tamam boolean, p_ek text default '') returns text language sql
as $$ select case when p_tamam then 'tamam ' || p_ad else 'HATA  ' || p_ad || '  -> ' || coalesce(p_ek, 'boş') end $$;

-- Sorgu tam bu kadar satır döndürmeli.
create function test.satir(p_ad text, p_sql text, p_beklenen int) returns text language plpgsql as $$
declare n int;
begin
  execute format('select count(*) from (%s) x', p_sql) into n;
  return test.sonuc(p_ad, n = p_beklenen, n || ' satır, beklenen ' || p_beklenen);
exception when insufficient_privilege then
  return test.sonuc(p_ad, p_beklenen = 0, sqlerrm);
end $$;

-- Tek değer beklenir.
create function test.deger(p_ad text, p_sql text, p_beklenen text) returns text language plpgsql as $$
declare v text;
begin
  execute p_sql into v;
  return test.sonuc(p_ad, v is not distinct from p_beklenen, coalesce(v, 'boş') || ', beklenen ' || coalesce(p_beklenen, 'boş'));
end $$;

-- Geçmemeli: yetki hatası, kuralın hatası ya da hiçbir satıra dokunmama.
-- Yazım hatası gibi başka bir hata testi geçirmez. Başarırsa geri alınır.
create function test.ret(p_ad text, p_sql text) returns text language plpgsql as $$
declare n int;
begin
  begin
    execute p_sql;
    get diagnostics n = row_count;
    if n > 0 then raise exception using errcode = 'TT001'; end if;
    return test.sonuc(p_ad, true);
  exception
    when insufficient_privilege or raise_exception then return test.sonuc(p_ad, true);
    when sqlstate 'TT001' then return test.sonuc(p_ad, false, 'izin verildi, ' || n || ' satır');
    when others then return test.sonuc(p_ad, false, sqlstate || ' ' || sqlerrm);
  end;
end $$;

-- Tam olarak yetki hatası vermeli. Başka bir kuralın hatası yetki denetiminin yerine geçmez.
create function test.yetkisiz(p_ad text, p_sql text) returns text language plpgsql as $$
begin
  begin
    execute p_sql;
    raise exception using errcode = 'TT001';
  exception
    when insufficient_privilege then return test.sonuc(p_ad, true);
    when sqlstate 'TT001' then return test.sonuc(p_ad, false, 'izin verildi');
    when others then return test.sonuc(p_ad, false, sqlstate || ' ' || sqlerrm);
  end;
end $$;

-- Geçmeli ve kalıcıdır.
create function test.olur(p_ad text, p_sql text) returns text language plpgsql as $$
declare n int;
begin
  execute p_sql;
  get diagnostics n = row_count;
  return test.sonuc(p_ad, n > 0, 'hiçbir satır');
exception when others then return test.sonuc(p_ad, false, sqlstate || ' ' || sqlerrm);
end $$;

-- Bir satır hangi öğrencinin? Öğrenciye bağlı olmayan tabloda boş döner.
create function test.sahibi(p_tablo text, r jsonb) returns uuid language sql stable security definer as $$
  select case
    when p_tablo = 'ogrenci' then (r ->> 'id')::uuid
    when r ? 'ogrenci_id' then (r ->> 'ogrenci_id')::uuid
    when p_tablo = 'mesaj' then (select y.ogrenci_id from public.yazisma y where y.id = (r ->> 'yazisma_id')::uuid)
    when p_tablo = 'mesaj_eki' then (select y.ogrenci_id from public.mesaj m join public.yazisma y on y.id = m.yazisma_id where m.id = (r ->> 'mesaj_id')::uuid)
    when p_tablo = 'gorusme_notu' then (select x.ogrenci_id from public.randevu x where x.id = (r ->> 'randevu_id')::uuid)
    when p_tablo in ('yoklama_karari', 'yoklama_goruntuleme') then (select y.ogrenci_id from public.yoklama y where y.id = (r ->> 'yoklama_id')::uuid)
    when p_tablo in ('hesap', 'giris_bilgisi', 'iletisim', 'arama_istegi') then (select o.id from public.ogrenci o where o.id = coalesce(r ->> 'hesap_id', r ->> 'id')::uuid)
  end $$;
create function test.erisir(p_kisi text, p_ogrenci uuid) returns boolean language sql stable security definer as $$
  select exists (select 1 from test.erisim e where e.kisi = p_kisi and test.k(e.ogrenci) = p_ogrenci) $$;

grant execute on all functions in schema test to anon, authenticated;

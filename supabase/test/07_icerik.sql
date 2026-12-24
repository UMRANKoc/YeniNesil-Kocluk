-- Öğrenciye bağlı olmayan tabloları kim yazabilir, ve kendiliğinden işleyen kurallar.

create function test.ornek(p_tablo text) returns jsonb language plpgsql security definer as $$
declare r jsonb;
begin
  execute format('select to_jsonb(t) from public.%I t %s limit 1', p_tablo, case p_tablo
    when 'kitap' then 'where ekleyen_id = test.k(''deniz'')'
    when 'kitap_test' then 'where kitap_id in (select id from public.kitap where ekleyen_id = test.k(''deniz''))'
    when 'kamp' then 'where ekleyen_id = test.k(''deniz'')'
    when 'kamp_video' then 'where kamp_id in (select id from public.kamp where ekleyen_id = test.k(''deniz''))'
    when 'uygun_saat' then 'where koc_id = test.k(''deniz'')' else '' end) into r;
  return r;
end $$;

-- Var olan satırın kopyası eklenir: yetki hatası tekillik hatasından önce gelir.
create function test.icerik_yazamaz(p_kisi text) returns setof text language plpgsql as $$
declare t text; v_ekle text; v_degis text;
begin
  foreach t in array array['metin', 'ayar', 'ders', 'konu', 'konu_esleme', 'sinav_sablonu', 'sinav_sablonu_ders',
    'kitap', 'kitap_test', 'kamp', 'kamp_video', 'paket', 'paket_fiyati'] loop
    select string_agg(quote_ident(attname), ', ') filter (where has_column_privilege(attrelid, attnum, 'insert')),
      min(quote_ident(attname)) filter (where has_column_privilege(attrelid, attnum, 'update'))
    into v_ekle, v_degis from pg_attribute where attrelid = ('public.' || t)::regclass and attnum > 0 and not attisdropped;
    return next test.yetkisiz(p_kisi || ' ekleyemez: ' || t,
      format('insert into public.%I (%s) select %s from jsonb_populate_record(null::public.%I, %L)', t, v_ekle, v_ekle, t, test.ornek(t)));
    if v_degis is not null then
      return next test.ret(p_kisi || ' değiştiremez: ' || t, format('update public.%I set %s = %s%s', t, v_degis, v_degis,
        case when p_kisi = 'mine' and t = 'kamp' then ' where ekleyen_id <> auth.uid()'
          when p_kisi = 'mine' and t = 'kamp_video' then ' where kamp_id in (select id from public.kamp where ekleyen_id <> auth.uid())' else '' end));
    end if;
  end loop;
end $$;
grant execute on all functions in schema test to anon, authenticated;

select test.ol('elif');  select test.icerik_yazamaz('elif');
select test.ol('sevgi'); select test.icerik_yazamaz('sevgi');
-- Mine, Deniz'in kitabını ve kampını yazamaz; yönetici içeriğini hiç yazamaz.
select test.ol('mine');  select test.icerik_yazamaz('mine');

select test.olur('koç kitap ekler', $$insert into public.kitap (ders_id, ad, yayinevi, basim_yili, sinif, program) select id, 'Yeni kitap', 'Örnek', 2026, '8', '2018' from public.ders limit 1$$);
select test.olur('koç kendi kitabını düzeltir', $$update public.kitap set ad = 'Düzeltilmiş' where ad = 'Yeni kitap'$$);
select test.yetkisiz('koç kitabı başkasının üstüne yazamaz', $$update public.kitap set ekleyen_id = test.k('deniz') where ad = 'Düzeltilmiş'$$);
select test.olur('koç saat açar', $$insert into public.uygun_saat (baslangic, bitis) values (now() + interval '9 days', now() + interval '10 days')$$);
select test.yetkisiz('koç başkasının saatini açamaz', $$insert into public.uygun_saat (koc_id, baslangic, bitis) values (test.k('deniz'), now() + interval '9 days', now() + interval '10 days')$$);
select test.ol('elif');
select test.yetkisiz('öğrenci saat açamaz', $$insert into public.uygun_saat (baslangic, bitis) values (now() + interval '9 days', now() + interval '10 days')$$);
select test.yetkisiz('öğrenci açılmış denemeye ders ekleyemez', $$insert into public.deneme_ders select d.id, d.ogrenci_id, x.id, 20, 0, 0 from public.deneme d, public.ders x where d.ad = 'Eski deneme' and x.sinav = 'LGS' and x.ad = 'Türkçe'$$);
select test.satir('öğrenci taslak sınavı görmez', 'select 1 from public.sinav_sablonu where not yayinda', 0);
select test.satir('öğrenci taslak metni görmez', 'select 1 from public.metin where yayin_at is null', 0);
select test.olur('listede olmayan kitabı yazar', $$insert into public.ogrenci_kitap (ogrenci_id, yazilan_ad) values (test.k('elif'), 'Başka kitap')$$);
select test.deger('... koç onayı bekler', $$select durum from public.ogrenci_kitap where yazilan_ad = 'Başka kitap'$$, 'bekliyor');
select test.olur('listedeki kitabı seçer', $$insert into public.ogrenci_kitap (ogrenci_id, kitap_id) select test.k('elif'), id from public.kitap limit 1$$);
select test.deger('... hemen işler', $$select durum from public.ogrenci_kitap where kitap_id is not null$$, 'onayli');

-- Oturumu eski olan hiçbir ortak içeriği de görmez.
select test.sahne();
select gizli.oturumlari_kapat(test.k('elif'), now() + interval '1 hour');
select test.ol('elif');
select test.satir('eski oturum ortak içeriği görmez: ' || t, 'select 1 from public.' || t, 0)
from unnest(array['ders', 'konu', 'ayar', 'metin', 'kitap', 'sinav_sablonu', 'sinav_sablonu_ders', 'hesap', 'giris_bilgisi']) t;

select test.ol('yonetici');
select test.olur('yönetici konu ekler', $$insert into public.konu (ders_id, program, sinif, ad) select id, '2018', '8', 'Yeni' from public.ders limit 1$$);
select test.olur('yönetici fiyat ekler', $$insert into public.paket_fiyati (paket_id, tutar_kurus) select id, 5 from public.paket limit 1$$);

-- Kendiliğinden işleyen kurallar
select test.sahne();
select test.ret('öğrencinin koçu veli olamaz', $$update public.ogrenci set koc_id = test.k('sevgi') where id = test.k('elif')$$);
select test.ret('öğrenci veli yerine bağlanamaz', $$insert into public.veli_ogrenci (veli_id, ogrenci_id) values (test.k('kerem'), test.k('elif'))$$);
select test.ol('deniz');
select test.ret('program günü haftanın dışında olamaz', $$insert into public.program_gunu select id, ogrenci_id, hafta_basi + 7, 'tatil' from public.haftalik_program limit 1$$);
select test.ret('görev haftanın dışında olamaz', $$insert into public.gorev (program_id, ogrenci_id, gun, tur, ders_id, baslik, sure_dk, neden) select program_id, ogrenci_id, gun + 30, tur, ders_id, baslik, sure_dk, neden from public.gorev limit 1$$);
select test.ol('kerem');
select public.randevu_al(id, test.k('kerem')) is not null as x from public.uygun_saat order by baslangic limit 1;
select test.sahne();
select test.satir('alınan saat dolu', 'select 1 from public.uygun_saat where dolu', 1);
delete from auth.users where id = test.k('kerem');
select test.satir('öğrenci silinince saat boşalır', 'select 1 from public.uygun_saat where dolu', 0);

-- Kişi satırı görür ama değiştiremez. Hiçbir iş kuralı araya girmesin diye değer aynı bırakılır.
create function test.degismez(p_ad text, p_sql text) returns text language plpgsql as $$
declare n int;
begin
  begin
    execute p_sql;
    get diagnostics n = row_count;
    raise exception using errcode = 'TT001';
  exception
    when insufficient_privilege then n := 0;
    when sqlstate 'TT001' then null;
  end;
  return test.sonuc(p_ad, n = 0, n || ' satır');
end $$;
grant execute on function test.degismez(text, text) to authenticated;
select test.ol('toprak');
select test.degismez('öğrenci gördüğünü değiştiremez: ' || t, format('update public.%I set %I = %I', t, s, s))
from (values ('calisma_gunu', 'blok'), ('dershane_dersi', 'sira'), ('konu_takvimi', 'hafta_basi'), ('ogrenci_kamp', 'hiz'),
  ('ogrenci_kitap', 'durum'), ('haftalik_program', 'aciklama'), ('program_gunu', 'tur'), ('gorev', 'sira'),
  ('deneme', 'ad'), ('konusma_istegi', 'kapandi_at'), ('veri_talebi', 'sonuclandi_at'), ('koc_aciklamasi', 'govde'),
  ('yazisma', 'yanit_gerekmiyor_at'), ('randevu', 'baglanti'), ('ogrenci', 'hedef'), ('hesap', 'ad')) x (t, s);
select test.degismez('öğrenci açılmış denemenin yanlış nedenini değiştiremez', $$update public.deneme_yanlis_nedeni set neden = neden where deneme_id = (select id from public.deneme where ad = 'Eski deneme')$$);
select test.degismez('öğrenci koçun okuma saatini değiştiremez', 'update public.mesaj_okundu set okundu_at = okundu_at');
select test.ol('mine');
select test.degismez('koç öğrencinin izleme kaydını değiştiremez', 'update public.video_ilerleme set izlenen_yuzde = izlenen_yuzde');
select test.sahne();
insert into test.kisi (ad, rol, id) select 'taslak', 'program', id from public.haftalik_program where ogrenci_id = test.k('toprak') and gonderildi_at is null;
select test.ol('mine');
select test.olur('koç programı gönderir', $$select public.program_gonder(test.k('taslak'))$$);
select test.ol('hakan');
select test.satir('gönderilen plan veliye açılır', $$select 1 from public.veli_haftalik_plan(test.k('toprak'), date_trunc('week', gizli.bugun())::date + 7)$$, 3);

-- Her işlem x yetkisi olmaması gereken kişiler. Yalnız yetki hatası kabul edilir.
-- Bir de: public altındaki her işlem bu dosyada anılmalı.

create table test.islem (cagri text, ret text[]);
grant select on test.islem to authenticated;
create table test.not_ (ad text primary key, id uuid);
create function test.n(p text) returns uuid language sql stable security definer as $$ select id from test.not_ where ad = p $$;
insert into test.not_
select 'taslak', id from public.haftalik_program where ogrenci_id = test.k('elif') and gonderildi_at is null
union all select 'kamp', id from public.ogrenci_kamp where ogrenci_id = test.k('elif')
union all select 'gonderilmis', min(id::text)::uuid from public.haftalik_program where ogrenci_id = test.k('elif') and gonderildi_at is not null
union all select 'gorev', min(gorev_id::text)::uuid from public.gorev_isareti where ogrenci_id = test.k('elif') and durum = 'yapilmadi'
union all select 'yoklama', min(id::text)::uuid from public.yoklama where ogrenci_id = test.k('elif')
union all select 'yeni_deneme', id from public.deneme where ogrenci_id = test.k('elif') and ad = 'Yeni deneme'
union all select 'karne', id from public.karne where ogrenci_id = test.k('elif')
union all select 'kazanim', kazanim_id from public.deneme_kazanimi where ogrenci_id = test.k('elif')
union all select 'mesaj', m.id from public.mesaj m join public.yazisma y on y.id = m.yazisma_id where y.ogrenci_id = test.k('elif') and y.veli_id is null
union all select 'randevu', id from public.randevu where ogrenci_id = test.k('elif') and tur = 'sabit'
union all select 'metin', id from public.metin where tur = 'yoklama'
union all select 'sablon', id from public.sinav_sablonu where ad = 'LGS 2027';

insert into test.islem values
  ($$select public.ogrenci_onayla(test.k('elif'))$$,                    '{elif,kerem,sevgi,mine,yonetici}'),
  ($$select public.ogrenci_reddet(test.k('elif'))$$,                    '{elif,kerem,sevgi,mine,yonetici}'),
  ($$select public.hesap_kapat(test.k('elif'))$$,                       '{elif,kerem,sevgi,mine}'),
  ($$select public.hesap_kapat(test.k('sevgi'))$$,                      '{elif,sevgi,murat,mine}'),
  ($$select public.hesap_kapat(test.k('deniz'))$$,                      '{elif,sevgi,deniz,mine}'),
  ($$select public.hesap_kapat(test.k('yonetici'))$$,                   '{elif,sevgi,deniz,yonetici}'),
  ($$select public.hesap_kapat(null)$$,                                 '{elif,sevgi,deniz,yonetici}'),
  ($$select public.hesap_yeniden_ac(test.k('elif'))$$,                  '{elif,kerem,sevgi,mine}'),
  ($$select public.koc_ata(test.k('elif'), test.k('mine'))$$,           '{elif,sevgi,deniz,mine}'),
  ($$select public.veli_bagla(test.k('hakan'), test.k('elif'))$$,       '{elif,sevgi,hakan,deniz,mine}'),
  ($$select public.veli_ayir(test.k('sevgi'), test.k('elif'))$$,        '{elif,sevgi,murat,mine}'),
  ($$select * from public.davet_uret(test.k('elif'))$$,                 '{elif,kerem,sevgi,mine}'),
  ($$select * from public.davet_uret(test.k('mine'))$$,                 '{elif,sevgi,deniz,mine}'),
  ($$select public.veli_kodu_ver(test.k('sevgi'))$$,                    '{elif,sevgi,deniz,mine}'),
  ($$select public.numara_dogrula(test.k('sevgi'), '+905000000000')$$,  '{elif,sevgi,deniz,mine}'),
  ($$select public.yenilemeyi_istemedim()$$,                            '{deniz,yonetici}'),
  ($$select public.ogrenci_kodu_ver(test.k('elif'), 'yuz_yuze')$$,       '{elif,kerem,sevgi,murat,sema,deniz,mine}'),
  ($$select public.beni_ara()$$,                                        '{elif,sevgi,deniz,yonetici}'),
  ($$select public.arama_dogrula(null, '1234')$$,                       '{elif,sevgi,deniz,mine}'),
  ($$select public.arama_kapat(null)$$,                                 '{elif,sevgi,deniz,mine}'),
  ($$select public.hesabi_koru(test.k('sevgi'))$$,                      '{elif,sevgi,deniz,mine}'),
  ($$select public.hesabi_koru(test.k('deniz'))$$,                      '{deniz,yonetici}'),
  ($$select public.riza_ver(test.k('elif'), test.n('metin'))$$,         '{elif,kerem,nur,deniz,yonetici}'),
  ($$select public.riza_ver(test.k('irmak'), test.n('metin'))$$,        '{sema,sevgi,mine,yonetici}'),
  ($$select public.riza_geri_al(test.k('elif'), 'hesap_acma')$$,        '{elif,kerem,nur,deniz,yonetici}'),
  ($$select public.riza_geri_al(test.k('irmak'), 'hesap_acma')$$,       '{sema,sevgi,mine,yonetici}'),
  ($$select public.veliye_izin(test.k('sevgi'), true)$$,                '{sevgi,deniz,yonetici}'),
  ($$select public.baslangic_bakildi(test.k('elif'))$$,                 '{elif,kerem,sevgi,mine}'),
  ($$select public.gunleri_yaz(test.k('elif'), '[]')$$,                 '{kerem,sevgi,mine}'),
  ($$select public.gunleri_yaz(null, '[]')$$,                           '{elif,sevgi,deniz}'),
  ($$select public.haftayi_yanitla(gizli.bugun(), 'ayni')$$,            '{sevgi,deniz,yonetici}'),
  ($$select public.program_yaz(test.k('elif'), date_trunc('week', gizli.bugun())::date + 7, '{}')$$, '{elif,sevgi,mine}'),
  ($$select public.program_yaz(null, date_trunc('week', gizli.bugun())::date + 7, '{}')$$, '{elif,sevgi,deniz}'),
  ($$select public.haftam_yaz(date_trunc('week', gizli.bugun())::date + 7, '[]')$$, '{sevgi,deniz,yonetici}'),
  ($$select public.koc_listem()$$,                                      '{elif,sevgi,yonetici}'),
  ($$select public.koc_isareti_yaz(gizli.bugun(), 'sessiz-' || test.k('elif'), jsonb_build_object('ogrenciId', test.k('elif')), '{"is":"gorustu"}')$$, '{elif,sevgi,mine,yonetici}'),
  ($$select public.sinifim_yanlis()$$,                                 '{sevgi,deniz,yonetici}'),
  ($$select public.kitabim_yok('Matematik')$$,                         '{sevgi,deniz,yonetici}'),
  ($$select public.sinif_dogru(test.k('elif'))$$,                      '{elif,kerem,sevgi,mine}'),
  ($$select public.program_gonder(test.n('taslak'))$$,                  '{elif,sevgi,mine}'),
  ($$select public.program_geri_al(test.n('gonderilmis'))$$,            '{elif,sevgi,mine}'),
  ($$select public.gorev_devret(test.n('gorev'), gizli.bugun() + 1)$$,   '{elif,sevgi,mine}'),
  ($$select public.deneme_kaydet(test.k('elif'), test.n('sablon'), 'x', gizli.bugun(), '[]')$$, '{kerem,sevgi,mine}'),
  ($$select public.deneme_duzelt(test.n('yeni_deneme'), 'x')$$,         '{kerem,sevgi,mine}'),
  ($$select public.deneme_sil(test.n('yeni_deneme'))$$,                 '{kerem,sevgi,mine,deniz,yonetici}'),
  ($$select public.deneme_geri_getir(test.n('yeni_deneme'))$$,          '{kerem,sevgi,mine}'),
  ($$select public.deneme_konu_sec(test.n('yeni_deneme'), '{}')$$,      '{kerem,sevgi,mine}'),
  ($$select public.deneme_yaz(test.n('yeni_deneme'), test.n('sablon'), 'x', 'x', gizli.bugun(), 'tam', '[]')$$, '{kerem,sevgi,mine,deniz,yonetici}'),
  ($$select public.deneme_konulari(test.n('yeni_deneme'), '{}', '{}')$$, '{kerem,sevgi,mine,deniz,yonetici}'),
  ($$select public.kazanim_bagla(test.n('kazanim'))$$,                  '{elif,kerem,sevgi}'),
  ($$select public.karne_coz(test.n('karne'))$$,                        '{kerem,sevgi,mine}'),
  ($$select public.karne_beklet(test.n('karne'), 'vazgecildi')$$,       '{kerem,sevgi,mine}'),
  ($$select * from public.karne_kaydet(array[test.n('karne')])$$,       '{kerem,sevgi,mine}'),
  ($$select * from public.karne_kaydet('{}')$$,                         '{elif,sevgi,deniz,yonetici}'),
  ($$select public.karne_geri_al(test.n('karne'))$$,                    '{elif,kerem,sevgi,mine}'),
  ($$select public.karne_kaydini_geri_al()$$,                           '{elif,sevgi}'),
  ($$select public.karne_yukle('karne_degil')$$,                        '{sevgi}'),
  ($$select public.karnemi_kaydet(gen_random_uuid(), 'x', 'x', gizli.bugun(), '[]')$$, '{sevgi,deniz,yonetici}'),
  ($$select public.karneleri_oku()$$,                                   '{elif,sevgi}'),
  ($$select public.karneleri_yaz('{"tur": "kapat"}')$$,                 '{elif,sevgi}'),
  ($$select public.itiraz_et(test.n('yeni_deneme'), 'benim_degil')$$,   '{kerem,sevgi,deniz,mine,yonetici}'),
  ($$select public.itirazi_geri_cek(test.n('yeni_deneme'))$$,           '{kerem,sevgi,deniz,mine,yonetici}'),
  ($$select public.itiraz_sonuclandir(test.n('yeni_deneme'), 'dogru')$$, '{elif,kerem,sevgi,mine}'),
  ($$select public.mesaj_geri_cek(test.n('mesaj'))$$,                   '{elif,kerem,sevgi,deniz,mine,yonetici}'),
  ($$select public.mesaj_yap(jsonb_build_object('tur', 'oku', 'yazisma', (select yazisma_id from public.mesaj where id = test.n('mesaj'))))$$, '{kerem,sevgi,mine,yonetici}'),
  ($$select public.duyuru_gonder('veli', 'hepsi', 'x')$$,               '{elif,sevgi,yonetici}'),
  ($$select public.kitaplarim(test.k('elif'))$$,                        '{kerem,sevgi,mine,yonetici}'),
  ($$select public.kitaplarim()$$,                                      '{sevgi,yonetici}'),
  ($$select public.kitap_yaz(test.k('elif'), 'x', '{}')$$,              '{kerem,sevgi,mine,yonetici}'),
  ($$select public.kitap_yaz(null, null, null, '{"ekle": {}}')$$,       '{elif,sevgi,yonetici}'),
  ($$select public.kitap_geri_al(gen_random_uuid())$$,                  '{elif,sevgi,yonetici}'),
  ($$select public.kamplarim(date_trunc('week', gizli.bugun())::date)$$, '{elif,sevgi,yonetici}'),
  ($$select public.kamplarim(date_trunc('week', gizli.bugun())::date, test.k('elif'))$$, '{elif,kerem,sevgi,mine,yonetici}'),
  ($$select public.kamp_listesi((select kamp_id from public.ogrenci_kamp limit 1))$$, '{elif,sevgi,yonetici}'),
  ($$select public.kamp_kur(jsonb_build_object('ogrenci', test.k('elif')))$$, '{elif,kerem,sevgi,mine,yonetici}'),
  ($$select public.kamp_sil(test.n('kamp'))$$,                         '{elif,kerem,sevgi,mine,yonetici}'),
  ($$select public.kamp_yaz(test.n('kamp'), '{}')$$,                   '{elif,kerem,sevgi,mine,yonetici}'),
  ($$select public.yazisma_ac(test.k('elif'))$$,                        '{kerem,nur,mine,yonetici}'),
  ($$select public.yazisma_ac(test.k('elif'), test.k('hakan'))$$,       '{kerem,nur,deniz,mine,yonetici}'),
  ($$select public.yazisma_ac(null)$$,                                  '{elif,sevgi,deniz,yonetici}'),
  ($$select public.randevu_yap(jsonb_build_object('tur', 'iptal', 'id', test.n('randevu')))$$, '{kerem,sevgi,mine,yonetici}'),
  ($$select public.yonetim_oku()$$,                                     '{elif,sevgi,deniz}'),
  ($$select public.yonetim_yap('{"tur": "fiyatlariKapat"}')$$,         '{elif,sevgi,deniz}'),
  ($$select public.izin_yaz('bugun')$$,                                 '{elif,sevgi,yonetici}'),
  ($$select public.yoklama_yaz(1, 2, 3, 4)$$,                           '{sevgi,deniz,yonetici}'),
  ($$select * from public.yoklama_oku(array[test.n('yoklama')])$$,             '{elif,kerem,sevgi,mine,yonetici}'),
  ($$select public.yoklama_karar_ver(test.n('yoklama'), 'okundu')$$,    '{elif,kerem,sevgi,mine,yonetici}');

create function test.isle(p_kisi text) returns setof text language sql as $$
  select test.yetkisiz(p_kisi || ' yapamaz: ' || cagri, cagri) from test.islem where p_kisi = any (ret) $$;
grant execute on all functions in schema test to anon, authenticated;
select test.ol('elif');     select test.isle('elif');
select test.ol('kerem');    select test.isle('kerem');
select test.ol('sevgi');    select test.isle('sevgi');
select test.ol('murat');    select test.isle('murat');
select test.ol('nur');      select test.isle('nur');
select test.ol('hakan');    select test.isle('hakan');
select test.ol('irmak');    select public.veliye_izin(test.k('sema'), true);
select test.ol('sema');     select test.isle('sema');
select test.ol('deniz');    select test.isle('deniz');
select test.ol('mine');     select test.isle('mine');
select test.ol('yonetici'); select test.isle('yonetici');

-- İkinci adımı geçmeyen koç hiçbirini yapamaz.
select test.ol('deniz', 'aal1');
select test.yetkisiz('ikinci adımsız koç yapamaz: ' || cagri, cagri) from test.islem where not 'deniz' = any (ret);

-- Hata vermeyen, boş dönen işlemler.
select test.ol('mine');
select test.satir('başka koç bekleyen yoklamayı görmez', $$select 1 from public.yoklama_bekleyen() where ogrenci_id in (test.k('elif'), test.k('kerem'))$$, 0);
select test.satir('koç kendi öğrencilerinin bekleyen yoklamasını görür', 'select 1 from public.yoklama_bekleyen() where karar is null', 2);
select test.satir('başka koç özeti göremez', $$select 1 from public.veli_haftalik_ozet(test.k('elif'), date_trunc('week', gizli.bugun())::date)$$, 0);
select test.ol('yonetici');
select test.satir('kod bekleyen yokken liste boş', 'select 1 from public.kod_bekleyenler()', 0);
select test.satir('yönetici bekleyen yoklamayı görmez', 'select 1 from public.yoklama_bekleyen()', 0);
select test.ol('kerem');
select public.deneme_paylas(test.n('yeni_deneme')), public.program_acildi(test.n('gonderilmis'));
select test.ol('sevgi');
select public.deneme_paylas(test.n('yeni_deneme')), public.program_acildi(test.n('gonderilmis'));
select test.sahne();
select test.satir('başkası denemeyi paylaşamaz', $$select 1 from public.deneme where id = test.n('yeni_deneme') and veliye_acik_at > now()$$, 1);
select test.satir('başkası programı açılmış gösteremez', $$select 1 from public.haftalik_program where id = test.n('gonderilmis') and ogrenci_acti_at is null$$, 1);
select test.satir('izinsiz denemeler hiçbir şeyi değiştirmedi', $$select 1 from public.hesap where durum <> 'acik'$$, 0);

select test.sonuc('public altındaki her işlem denendi', count(*) = 0, string_agg(p.proname, ', '))
from pg_proc p where p.pronamespace = 'public'::regnamespace
  and p.proname not in ('durumum', 'tum_cihazlardan_cik', 'giris_istekleri',
    'veli_haftalik_plan', 'veli_kamplari', 'koc_kimligi', 'veli_haftalik_ozet', 'deneme_paylas', 'program_acildi', 'yoklama_bekleyen', 'randevularim', 'yoklamam', 'mesajlarim',
    'karne_bilgisi', 'karneye_bak', 'karnem', 'karne_haberi', 'karnemi_sil', 'ek_sahibi', 'izinlerim', 'hatirlatmalarim', 'hatirlatma_yaz', 'bildirim_anahtarim', 'veri_taleplerim', 'veri_iste', 'veri_talepleri', 'veri_talebi_bitir', 'toplu_islerim', 'alanimi_sec', 'toplu_yap', 'kendi_izinlerim', 'sabit_gorusmelerim', 'sabit_gorusme_yaz', 'kurum_sorumlusu', 'izin_degistir', 'bekleyen_ekim', 'mesaj_ilk_hali', 'duyuru_sayisi', 'hesap_durumum', 'haftanin_gunleri', 'kitap_konulari', 'kod_bekleyenler')
  and not exists (select 1 from test.islem where cagri like '%public.' || p.proname || '(%');

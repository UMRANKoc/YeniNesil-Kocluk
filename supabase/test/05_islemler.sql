-- Her işlem x yetkisi olmaması gereken kişiler. Yalnız yetki hatası kabul edilir.
-- Bir de: public altındaki her işlem bu dosyada anılmalı.

create table test.islem (cagri text, ret text[]);
grant select on test.islem to authenticated;
create table test.not_ (ad text primary key, id uuid);
create function test.n(p text) returns uuid language sql stable security definer as $$ select id from test.not_ where ad = p $$;
insert into public.randevu (ogrenci_id, koc_id, baslangic, bitis) values (test.k('elif'), test.k('deniz'), now() + interval '5 days', now() + interval '6 days');
insert into test.not_
select 'taslak', id from public.haftalik_program where ogrenci_id = test.k('elif') and gonderildi_at is null
union all select 'gonderilmis', min(id::text)::uuid from public.haftalik_program where ogrenci_id = test.k('elif') and gonderildi_at is not null
union all select 'gorev', min(gorev_id::text)::uuid from public.gorev_isareti where ogrenci_id = test.k('elif') and durum = 'yapilmadi'
union all select 'yoklama', min(id::text)::uuid from public.yoklama where ogrenci_id = test.k('elif')
union all select 'yeni_deneme', id from public.deneme where ogrenci_id = test.k('elif') and ad = 'Yeni deneme'
union all select 'randevu', id from public.randevu where ogrenci_id = test.k('elif') and bitis > now() + interval '5 days'
union all select 'saat', min(id::text)::uuid from public.uygun_saat where koc_id = test.k('deniz')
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
  ($$select public.riza_ver(test.k('elif'), test.n('metin'))$$,         '{elif,kerem,nur,deniz,yonetici}'),
  ($$select public.riza_ver(test.k('irmak'), test.n('metin'))$$,        '{sema,sevgi,mine,yonetici}'),
  ($$select public.riza_geri_al(test.k('elif'), 'hesap_acma')$$,        '{elif,kerem,nur,deniz,yonetici}'),
  ($$select public.riza_geri_al(test.k('irmak'), 'hesap_acma')$$,       '{sema,sevgi,mine,yonetici}'),
  ($$select public.veliye_izin(test.k('sevgi'), true)$$,                '{sevgi,deniz,yonetici}'),
  ($$select public.baslangic_bakildi(test.k('elif'))$$,                 '{elif,kerem,sevgi,mine}'),
  ($$select public.program_gonder(test.n('taslak'))$$,                  '{elif,sevgi,mine}'),
  ($$select public.program_geri_al(test.n('gonderilmis'))$$,            '{elif,sevgi,mine}'),
  ($$select public.gorev_devret(test.n('gorev'), gizli.bugun() + 1)$$,   '{elif,sevgi,mine}'),
  ($$select public.deneme_kaydet(test.k('elif'), test.n('sablon'), 'x', gizli.bugun(), '[]')$$, '{kerem,sevgi,mine}'),
  ($$select public.yazisma_ac(test.k('elif'))$$,                        '{kerem,nur,mine,yonetici}'),
  ($$select public.yazisma_ac(test.k('elif'), test.k('hakan'))$$,       '{kerem,nur,deniz,mine,yonetici}'),
  ($$select public.yazisma_ac(null)$$,                                  '{elif,sevgi,deniz,yonetici}'),
  ($$select public.randevu_al(test.n('saat'), test.k('elif'))$$,        '{kerem,nur,mine,yonetici}'),
  ($$select public.randevu_iptal(test.n('randevu'))$$,                  '{kerem,sevgi,mine,yonetici}'),
  ($$select * from public.yoklama_oku(test.n('yoklama'))$$,             '{elif,kerem,sevgi,mine,yonetici}'),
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
select test.satir('koç kendi öğrencilerinin bekleyen yoklamasını görür', 'select 1 from public.yoklama_bekleyen()', 2);
select test.satir('başka koç özeti göremez', $$select 1 from public.veli_haftalik_ozet(test.k('elif'), date_trunc('week', gizli.bugun())::date)$$, 0);
select test.ol('yonetici');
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
  and p.proname not in ('durumum', 'tum_cihazlardan_cik', 'giris_istekleri', 'acik_paketler', 'baglantili_paket',
    'veli_haftalik_plan', 'veli_haftalik_ozet', 'deneme_paylas', 'program_acildi', 'yoklama_bekleyen')
  and not exists (select 1 from test.islem where cagri like '%public.' || p.proname || '(%');

-- Velinin izinleri: ayrı yoklama izni, geri alma, yeniden verme.
create function test.izin(p text) returns text language sql as $$
  select concat_ws(' ', x ->> 'hesap', x ->> 'kapali', x ->> 'yoklama') from jsonb_array_elements(public.izinlerim()) x where x ->> 'id' = test.k(p)::text $$;
grant execute on all functions in schema test to anon, authenticated;

select test.ol('elif');
select test.deger('öğrencide liste boş', 'select public.izinlerim()::text', '[]');
select test.yetkisiz('velili öğrenci kendi iznini geri alamaz', $$select public.izin_degistir(test.k('elif'), 'yoklama', false)$$);
select test.ol('deniz');
select test.yetkisiz('koç izin veremez', $$select public.izin_degistir(test.k('elif'), 'yoklama', true)$$);
select test.yetkisiz('koç izni geri alamaz', $$select public.izin_degistir(test.k('elif'), 'hesap_acma', false)$$);
select test.ol('sevgi');
select test.olur('veli yoklama iznini verir', $$select public.izin_degistir(test.k('elif'), 'yoklama', true)$$);
select test.deger('iki izin ayrı görünür', $$select test.izin('elif')$$, 'true false true');
select test.yetkisiz('başkasının çocuğuna dokunamaz', $$select public.izin_degistir(test.k('kerem'), 'hesap_acma', false)$$);
select test.ret('başka tür izin yazılamaz', $$select public.izin_degistir(test.k('elif'), 'tanitim', true)$$);
select test.ret('boş karar geçmez', $$select public.izin_degistir(test.k('elif'), 'yoklama', null)$$);
select test.olur('yoklama iznini geri alır', $$select public.izin_degistir(test.k('elif'), 'yoklama', false)$$);
select test.deger('hesap açık kalır', $$select test.izin('elif')$$, 'true false false');
select test.ol('elif');
select test.yetkisiz('izinsiz yoklama yazılamaz', 'select public.yoklama_yaz(5, 5, 5, 5)');
select test.ol('sevgi');
select test.olur('hesap onayını geri alır', $$select public.izin_degistir(test.k('elif'), 'hesap_acma', false)$$);
select test.deger('hesap kapanır, veli görmeye devam eder', $$select test.izin('elif')$$, 'false true false');
select test.sahne();
select test.ret('onaysız hesap sunucudan da açılmaz', $$update public.hesap set durum = 'acik' where id = test.k('elif')$$);
select test.ol('sevgi');
select test.olur('yeniden onaylar', $$select public.izin_degistir(test.k('elif'), 'hesap_acma', true)$$);
select test.deger('hesap kendiliğinden açılmaz', $$select test.izin('elif')$$, 'true true false');
select test.sahne();
select test.olur('kurum açabilir', $$update public.hesap set durum = 'acik' where id = test.k('elif')$$);
insert into gizli.kisitli (hesap_id) values (test.k('sevgi'));
select test.ol('sevgi');
select test.yetkisiz('kısıtlı veli yeni izin veremez', $$select public.izin_degistir(test.k('elif'), 'yoklama', true)$$);
select test.olur('kısıtlı veli onayını geri alabilir', $$select public.izin_degistir(test.k('elif'), 'hesap_acma', false)$$);

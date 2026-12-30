-- Donan özet ve işlev çağrısı.
create function test.h(p int) returns date language sql stable as $$ select date_trunc('week', gizli.bugun())::date + 7 * p $$;
create function test.say(p int) returns text language sql stable as $$
  select concat_ws('/', planlanan, yapilan, sonucu_girilmedi, yarim, bekleyen) from public.veli_haftalik_ozet(test.k('elif'), test.h(p)) $$;
create function test.dondur() returns void language sql security definer as $$ select sunucu.ozetleri_dondur() $$;
create function test.boz() returns void language sql security definer as $$
  delete from public.gorev_isareti i using public.gorev g join public.haftalik_program p on p.id = g.program_id
  where i.gorev_id = g.id and p.ogrenci_id = test.k('elif') and p.hafta_basi = test.h(-2) $$;
create table test.once (kim text, say text);
grant all on test.once to authenticated;
grant execute on all functions in schema test to anon, authenticated;

select test.ol('sevgi');
insert into test.once values ('veli', test.say(-1));
select test.deger('donmadan sayılar gelir', $$select (say like '3/%')::text from test.once$$, 'true');
select test.sahne();
-- İki hafta öncesinin pazartesi 18.00'i her gün geçmiştedir; geçen haftanınki pazartesi günü henüz gelmemiş olabilir.
update public.haftalik_program set hafta_basi = test.h(-3) where ogrenci_id = test.k('elif') and hafta_basi = test.h(-2);
update public.haftalik_program set hafta_basi = test.h(-2) where ogrenci_id = test.k('elif') and hafta_basi = test.h(-1);
select test.dondur();
select test.satir('süren hafta donmaz', $$select 1 from gizli.donan_ozet d join public.haftalik_program p on p.id = d.program_id where p.hafta_basi >= test.h(0)$$, 0);
select test.boz();
select test.dondur();
select test.ol('sevgi');
select test.deger('donan sayı değişmez', $$select (test.say(-2) = say)::text from test.once$$, 'true');
select test.ol('elif');
select test.deger('öğrenci de aynısını görür', $$select (test.say(-2) = say)::text from test.once$$, 'true');
select test.ol('deniz');
select test.deger('koç bugünkü hâlini görür', $$select test.say(-2)$$, '3/0/0/0/3');
select test.yetkisiz('koç donmuş sayıya doğrudan ulaşamaz', 'select 1 from gizli.donan_ozet');

select test.sahne();
select test.ret('anahtar yoksa çağrılmaz', $$select sunucu.islevi_cagir('dosya', 'temizle')$$);
insert into vault.secrets (name, secret) values ('islev_adresi', 'https://ornek.invalid/functions/v1/'), ('islev_anahtari', 'uydurma');
select test.olur('işlev çağrılır', $$select sunucu.islevi_cagir('dosya', 'temizle')$$);
select test.deger('adres, iş ve anahtar doğru gider', $$select url || ' ' || (body ->> 'is') || ' ' || (headers ->> 'Authorization') from net.giden$$, 'https://ornek.invalid/functions/v1/dosya temizle Bearer uydurma');

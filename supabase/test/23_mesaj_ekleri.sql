-- Mesaj ekleri: kim yükler, mesaja nasıl girer, kim görür, depodan ne zaman silinir.

create table test.not_ (ad text primary key, id uuid);
create function test.n(p text) returns uuid language sql stable security definer as $$ select id from test.not_ where ad = p $$;
insert into test.not_ select x, gen_random_uuid() from unnest(array['e1', 'e2', 'e3', 'm1', 'm2', 'm3']) x;
insert into test.not_ select 'y_elif', id from public.yazisma where ogrenci_id = test.k('elif') and veli_id is null;
create function test.yukle(p text, p_kim text) returns void language sql security definer as $$ select sunucu.ek_yaz(test.k(p_kim), test.n(p), p || '.jpg', 'jpg', 5000) $$;
create function test.gonder(p_mesaj text, p_yazi text, variadic p_ek text[]) returns void language sql as $$
  select public.mesaj_yap(jsonb_build_object('tur', 'gonder', 'yazisma', test.n('y_elif'), 'id', test.n(p_mesaj), 'yazi', p_yazi,
    'ekler', (select coalesce(jsonb_agg(jsonb_build_object('id', test.n(x))), '[]') from unnest(p_ek) x where x <> ''))) $$;
create function test.silinecek() returns text language sql security definer as $$ select coalesce(string_agg(n.ad, ',' order by n.ad), 'yok') from sunucu.silinecek_dosyalar() s join test.not_ n on n.id = s $$;
grant execute on all functions in schema test to anon, authenticated;

select test.ol('elif');
select test.deger('öğrenci yükleyebilir', 'select (public.ek_sahibi() = test.k(''elif''))::text', 'true');
select test.yetkisiz('kaydı işlev yazar', $$select sunucu.ek_yaz(test.k('elif'), gen_random_uuid(), 'a', 'jpg', 1)$$);
select test.yetkisiz('bekleyen dosyayı kimse okuyamaz', 'select 1 from gizli.bekleyen_ek');
select test.ol('yonetici');
select test.deger('yazışması olmayan yükleyemez', $$select coalesce(public.ek_sahibi()::text, 'yok')$$, 'yok');
select test.sahne();
select test.yukle('e1', 'elif'), test.yukle('e2', 'elif'), test.yukle('e3', 'deniz');
select test.ol('elif');
select test.deger('göndermeden kendi dosyasını görür, başkasınınkini göremez', $$select public.bekleyen_ekim(test.n('e1')) || ' ' || public.bekleyen_ekim(test.n('e3'))$$, 'true false');
select test.ret('başkasının yüklediği dosya konamaz', $$select test.gonder('m1', 'bak', 'e3')$$);
select test.ret('yazısız ve dosyasız mesaj gitmez', $$select test.gonder('m1', ' ', '')$$);
select test.olur('yalnız dosyayla gider', $$select test.gonder('m1', '', 'e2', 'e1')$$);
select test.olur('aynı iş ikinci kez gelebilir', $$select test.gonder('m1', '', 'e2', 'e1')$$);
select test.ret('gönderilmiş dosya başka mesaja konamaz', $$select test.gonder('m2', 'yine', 'e1')$$);
select test.ol('deniz');
select test.deger('koç sırasıyla görür', $$select string_agg(e ->> 'ad', ',' order by n) from jsonb_array_elements(public.mesajlarim() -> 'yazismalar') y, jsonb_array_elements(y -> 'mesajlar') m,
  jsonb_array_elements(m -> 'ekler') with ordinality x (e, n) where m ->> 'id' = test.n('m1')::text$$, 'e2.jpg,e1.jpg');
select test.satir('açabilir', $$select 1 from public.mesaj_eki where id = test.n('e1')$$, 1);
select test.ol('mine');
select test.satir('öbür koç açamaz', $$select 1 from public.mesaj_eki where id = test.n('e1')$$, 0);
select test.ol('sevgi');
select test.satir('veli çocuğunun yazışmasındakini açamaz', $$select 1 from public.mesaj_eki where id = test.n('e1')$$, 0);
select test.ol('deniz');
select test.olur('koç gönderir', $$select test.gonder('m3', 'çözüm', 'e3')$$);
select public.mesaj_geri_cek(test.n('m3'));
select test.ol('elif');
select test.satir('geri çekilenin dosyası kapanır', $$select 1 from public.mesaj_eki where id = test.n('e3')$$, 0);

select test.sahne();
select test.deger('duran dosya silinmez', 'select test.silinecek()', 'yok');
insert into test.not_ values ('e4', gen_random_uuid()), ('e5', gen_random_uuid());
select test.yukle('e4', 'elif'), test.yukle('e5', 'elif');
update gizli.bekleyen_ek set yuklendi_at = now() - interval '25 hours' where id = test.n('e4');
delete from public.mesaj where id = test.n('m1');
select test.deger('gönderilmeyen bir günde, kaydı giden hemen silinir', 'select test.silinecek()', 'e1,e2,e4');
select sunucu.dosyalar_silindi(array[test.n('e1'), test.n('e2'), test.n('e4')]);
select test.deger('silinen listeden düşer', 'select test.silinecek()', 'yok');
insert into gizli.bekleyen_ek (id, hesap_id, ad, tur, boyut) select gen_random_uuid(), test.k('elif'), 'x', 'pdf', 1 from generate_series(1, 20);
select test.ol('elif');
select test.deger('çok bekleyen dosyası olan yenisini ekleyemez', $$select coalesce(public.ek_sahibi()::text, 'yok')$$, 'yok');

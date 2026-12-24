-- Kurum ayarları: tatiller, koç izindeyken sorumlu, koçun görüşme adresi.
create function test.is(p_tur text, p_ek jsonb default '{}') returns jsonb language sql as $$ select public.yonetim_yap(jsonb_build_object('tur', p_tur) || p_ek) $$;
create function test.gun(p int) returns text language sql stable as $$ select ((now() at time zone 'Europe/Istanbul')::date + p)::text $$;
create function test.bekleyen() returns text language sql as $$ select coalesce((select x -> 'bekleyen' #>> '{}' from jsonb_array_elements(public.yonetim_oku() -> 'izinliler') x where x ->> 'id' = test.k('deniz')::text), 'yok') $$;
delete from public.koc_izni;
grant execute on all functions in schema test to anon, authenticated;

select test.ol('deniz');
select test.yetkisiz('koç tatil giremez', $$select test.is('tatilEkle', jsonb_build_object('gun', test.gun(5), 'ad', 'x'))$$);
select test.deger('sorumlu seçilmeden koç bunu bilir', $$select coalesce(public.kurum_sorumlusu(), 'yok')$$, 'yok');
select test.olur('koç görüşme adresini değiştirir', $$insert into public.gorusme_odasi (baglanti) values ('https://meet.google.com/yeni') on conflict (koc_id) do update set baglanti = excluded.baglanti$$);
select test.olur('izne çıkar', $$select public.izin_yaz('bugun')$$);

select test.ol('yonetici');
select test.olur('yönetici tatil girer', $$select test.is('tatilEkle', jsonb_build_object('gun', test.gun(5), 'ad', 'Bayram'))$$);
select test.olur('aynı günün adı düzelir', $$select test.is('tatilEkle', jsonb_build_object('gun', test.gun(5), 'ad', 'Bayram, 1. gün'))$$);
select test.deger('listede bir kez görünür', $$select string_agg(x ->> 'ad', ',') from jsonb_array_elements(public.yonetim_oku() -> 'tatilListesi') x where x ->> 'gun' = test.gun(5)$$, 'Bayram, 1. gün');
select test.ret('geçmiş gün girilemez', $$select test.is('tatilEkle', jsonb_build_object('gun', test.gun(-1), 'ad', 'x'))$$);
select test.ret('adsız tatil girilemez', $$select test.is('tatilEkle', jsonb_build_object('gun', test.gun(6), 'ad', ' '))$$);
select test.olur('tatil kaldırılır', $$select test.is('tatilSil', jsonb_build_object('gun', test.gun(5)))$$);
select test.satir('kaldırılan gün tatil değildir', $$select 1 from public.tatil where gun = test.gun(5)::date$$, 0);
select test.ret('koç sorumlu seçilemez', $$select test.is('sorumluSec', jsonb_build_object('id', test.k('deniz')))$$);
select test.olur('yönetici sorumlu olur', $$select test.is('sorumluSec', jsonb_build_object('id', test.k('yonetici')))$$);
select test.deger('izindeki koçta bekleyeni adıyla görür', $$select (test.bekleyen() like '%Elif%')::text$$, 'true');
select test.deger('işlem kaydında Ayar türünde yazar', $$select x ->> 'tur' from jsonb_array_elements(public.yonetim_oku() -> 'kayit') x limit 1$$, 'Ayar');
select test.ol('deniz');
select test.deger('koç sorumlunun adını görür', 'select (length(public.kurum_sorumlusu()) > 1)::text', 'true');
select test.ol('elif');
select test.deger('öğrenci görmez', $$select coalesce(public.kurum_sorumlusu(), 'yok')$$, 'yok');
select test.sahne();
insert into public.yoklama_karari (yoklama_id, karar) select id, 'okundu' from public.yoklama on conflict (yoklama_id) do update set karar = 'okundu';
select test.ol('yonetici');
select test.deger('okununca beklemez', 'select test.bekleyen()', '[]');
select test.olur('sorumlu kaldırılır', $$select test.is('sorumluSec', '{"id": ""}')$$);
select test.deger('sorumlu boşalır', $$select coalesce(public.yonetim_oku() ->> 'sorumlu', 'yok')$$, 'yok');

-- Kamplar: kurma, yazma, programla bağ, velinin gördüğü, YouTube bilgisinin yenilenmesi.

create function test.hafta() returns date language sql stable as $$ select date_trunc('week', gizli.bugun())::date $$;
create function test.kampi() returns uuid language sql stable security definer as $$ select id from public.ogrenci_kamp where ogrenci_id = test.k('elif') and ad = 'Yeni kamp' $$;
create function test.video(p text) returns uuid language sql stable security definer as $$ select id from public.kamp_video where youtube_id = p $$;
create function test.kamp_oku(p text default 'Yeni kamp') returns jsonb language sql stable as $$
  select k from jsonb_array_elements(public.kamplarim(test.hafta(), test.k('elif')) -> 'kamplar') k where k ->> 'ad' = p $$;
create function test.kur(p_ek jsonb default '{}') returns jsonb language sql stable as $$
  select jsonb_build_object('ogrenci', test.k('elif'), 'ad', 'Yeni kamp', 'ders', 'Matematik', 'tempo', 2, 'hiz', 1, 'basla', test.hafta() + 7, 'ilk', test.hafta() + 20, 'enGec', test.hafta() + 27,
    'videolar', jsonb_build_array(jsonb_build_object('id', test.video('liste000001'), 'konu', 'Onaylı konu', 'no', 1), jsonb_build_object('id', test.video('liste000002'), 'konu', 'Onaylı konu', 'no', 2))) || p_ek $$;
create function test.gorevler() returns jsonb language sql stable as $$
  select jsonb_agg(jsonb_build_object('anahtar', x.t || test.kampi() || '-' || test.video('liste000001'), 'gun', x.g, 'is', x.i, 'ders', 'Matematik', 'konu', 'Onaylı konu', 'baslik', x.i, 'sure', 25, 'no', 1,
    'ek', case x.i when 'not' then jsonb_build_object('once', 'kv-' || test.kampi() || '-' || test.video('liste000001')) else '{}' end))
  from (values ('kv-', 0, 'video'), ('kt-', 1, 'not')) x (t, g, i) $$;

-- 1. Liste: "videolar" işlevi yazar, yeniden gelince numaralar değişmez.
create function test.liste(p jsonb) returns uuid language sql as $$ select sunucu.kamp_listesi_yaz(test.k('deniz'), 'PLdeneme', 'Örnek liste', 'Örnek Kanal', p) $$;
create function test.v(p_id text, p_baslik text default 'Video', p_gomulebilir boolean default true) returns jsonb language sql as $$
  select jsonb_build_object('id', p_id, 'baslik', p_baslik, 'sn', 900, 'gomulebilir', p_gomulebilir, 'cocuk', false) $$;
select test.liste(jsonb_build_array(test.v('liste000001'), test.v('liste000002'), test.v('liste000003'), test.v('liste000001')));
select test.deger('aynı video bir kez yazılır', $$select string_agg(youtube_id, ',' order by sira) from public.kamp_video v join public.kamp k on k.id = v.kamp_id where k.youtube_listesi = 'PLdeneme'$$, 'liste000001,liste000002,liste000003');
create table test.sakla as select test.video('liste000001') as id;
select test.liste(jsonb_build_array(test.v('liste000002'), test.v('liste000001', 'Yeni ad'), test.v('liste000004')));
select test.deger('yeniden gelen liste yeni sırasıyla durur', $$select string_agg(youtube_id, ',' order by sira) from public.kamp_video v join public.kamp k on k.id = v.kamp_id where k.youtube_listesi = 'PLdeneme' and v.listede$$, 'liste000002,liste000001,liste000004');
select test.deger('videonun numarası değişmez', $$select (test.video('liste000001') = (select id from test.sakla))::text$$, 'true');
grant execute on all functions in schema test to anon, authenticated;

select test.ol('sevgi');
select test.deger('işlev veliyi koç saymaz', 'select coalesce(public.koc_kimligi()::text, ''yok'')', 'yok');
select test.ol('deniz', 'aal1');
select test.deger('işlev ikinci adımsız koçu saymaz', 'select coalesce(public.koc_kimligi()::text, ''yok'')', 'yok');
select test.ol('deniz');
select test.deger('işlev koçu tanır', 'select (public.koc_kimligi() = test.k(''deniz''))::text', 'true');
select test.deger('listeden çıkan video gelmez', $$select jsonb_array_length(public.kamp_listesi((select kamp_id from public.kamp_video where youtube_id = 'liste000001')) -> 'videolar')::text$$, '3');
select test.yetkisiz('koç listeyi işlevsiz yazamaz', $$select sunucu.kamp_listesi_yaz(test.k('deniz'), 'x', 'x', 'x', '[]')$$);

-- 2. Kurma
select test.ret('videosuz kamp kurulmaz', $$select public.kamp_kur(test.kur('{"videolar": []}'))$$);
select test.ret('olmayan konu', $$select public.kamp_kur(test.kur(jsonb_build_object('videolar', jsonb_build_array(jsonb_build_object('id', test.video('liste000001'), 'konu', 'Uydurma', 'no', 1)))))$$);
select test.ret('onaysız konu', $$select public.kamp_kur(test.kur(jsonb_build_object('videolar', jsonb_build_array(jsonb_build_object('id', test.video('liste000001'), 'konu', 'Onaysız konu', 'no', 1)))))$$);
select test.ret('olmayan ders', $$select public.kamp_kur(test.kur('{"ders": "Kimya"}'))$$);
select test.ret('tempo en çok 4', $$select public.kamp_kur(test.kur('{"tempo": 5}'))$$);
select test.ret('hafta pazartesi başlar', $$select public.kamp_kur(test.kur(jsonb_build_object('basla', test.hafta() + 8)))$$);
select test.ret('en geç, ilk tarihten önce olamaz', $$select public.kamp_kur(test.kur(jsonb_build_object('enGec', test.hafta() + 10)))$$);
select test.olur('koç kampı kurar', 'select public.kamp_kur(test.kur())');
select test.deger('kamp daha gitmedi', $$select concat_ws(' ', k ->> 'yeni', k ->> 'durdu', jsonb_array_length(k -> 'videolar')) from test.kamp_oku() k$$, 'true false 2');
select test.yetkisiz('koç kampı elle yazamaz', $$update public.ogrenci_kamp set bitis = bitis$$);
select test.yetkisiz('koç videoyu elle ekleyemez', $$insert into public.ogrenci_kamp_videosu select * from public.ogrenci_kamp_videosu$$);
select test.deger('koçun konu kararı listede kalır', $$select v ->> 'konu' from jsonb_array_elements(public.kamp_listesi((select kamp_id from public.kamp_video where youtube_id = 'liste000001')) -> 'videolar') v where v ->> 'id' = test.video('liste000001')::text$$, 'Onaylı konu');
select test.ol('elif');
select test.satir('öğrenci gitmemiş kampı görmez', $$select 1 from public.ogrenci_kamp where ad = 'Yeni kamp'$$, 0);
select test.satir('öğrenci gitmemiş kampın videosunu görmez', $$select 1 from public.ogrenci_kamp_videosu where ogrenci_kamp_id = test.kampi()$$, 0);
select test.ol('sevgi');
select test.satir('veli gitmemiş kampı görmez', $$select 1 from public.veli_kamplari(test.k('elif')) where ad = 'Yeni kamp'$$, 0);
select test.satir('veli başka çocuğun kampını görmez', $$select 1 from public.veli_kamplari(test.k('kerem'))$$, 0);

-- 3. Program ile bağ. Fikstürdeki gelecek hafta programı gönderilmemiştir.
select test.ol('deniz');
select test.olur('kampın videosu programla gider', $$select public.program_yaz(test.k('elif'), test.hafta() + 7, '{}', '[]', test.gorevler(), true)$$);
select test.deger('görev videoya bağlanır', $$select string_agg(tur, ',' order by gun) from public.gorev where video_id = test.video('liste000001') and silindi_at is null$$, 'video,not');
select test.deger('programdaki video yeniden önerilmez', $$select concat_ws(' ', k ->> 'yeni', k #>> '{videolar,0,videosu_programda}', k #>> '{videolar,0,testi_programda}', k #>> '{videolar,1,videosu_programda}') from test.kamp_oku() k$$, 'false true true false');
select test.ret('giden kamp silinmez', 'select public.kamp_sil(test.kampi())');
select test.ol('elif');
select test.satir('öğrenci kampını görür', $$select 1 from public.ogrenci_kamp where ad = 'Yeni kamp'$$, 1);
select test.satir('öğrenci videonun adresini görür', $$select 1 from public.kamp_video where youtube_id = 'liste000001'$$, 1);
select test.satir('öğrenci listenin kalanını görmez', $$select 1 from public.kamp_video where youtube_id = 'liste000004'$$, 0);
select test.ol('sevgi');
select test.deger('veli bitişi görür', $$select (bitis = test.hafta() + 20)::text from public.veli_kamplari(test.k('elif')) where ad = 'Yeni kamp'$$, 'true');

-- 4. İzleme, takılma, test
select test.sahne();
update public.gorev set gun = gizli.bugun() - 1, program_id = (select id from public.haftalik_program where ogrenci_id = test.k('elif') and hafta_basi = date_trunc('week', gizli.bugun() - 1)::date)
where video_id = test.video('liste000001');
insert into public.gorev_isareti (gorev_id, ogrenci_id, durum, takildi) select id, ogrenci_id, 'yapildi', true from public.gorev where video_id = test.video('liste000001') and tur = 'video';
create function test.ilk(p text) returns text language sql stable as $$ select (test.kamp_oku() #> '{videolar,0}') ->> p $$;
grant execute on all functions in schema test to anon, authenticated;
select test.ol('deniz');
select test.deger('takıldığı görünür', $$select (test.ilk('takildi') is not null)::text$$, 'true');
select test.olur('koç testi açar', $$select public.kamp_yaz(test.kampi(), jsonb_build_object('acilan', jsonb_build_array(test.video('liste000001'))))$$);
select test.deger('... takılma kalkar', $$select coalesce(test.ilk('takildi'), 'yok') || ' ' || test.ilk('bitti')$$, 'yok true');
select test.olur('geri alır', $$select public.kamp_yaz(test.kampi(), jsonb_build_object('takilan', jsonb_build_array(test.video('liste000001'))))$$);
select test.deger('... yeniden takılı', $$select (test.ilk('takildi') is not null)::text$$, 'true');
select test.sahne();
insert into public.gorev_isareti (gorev_id, ogrenci_id, durum) select id, ogrenci_id, 'yapildi' from public.gorev where video_id = test.video('liste000001') and tur = 'not';
select test.ol('deniz');
select test.deger('testi yapılınca pekişir', $$select (test.ilk('test')::date = gizli.bugun() - 1)::text$$, 'true');

-- 5. Kampı değiştirme
select test.olur('koç tempoyu ve nedeni yazar', $$select public.kamp_yaz(test.kampi(), jsonb_build_object('tempo', 3, 'neden', 'Okul yoğundu', 'bitis', test.hafta() + 30))$$);
select test.deger('... ilk tarih durur', $$select concat_ws(' ', k ->> 'tempo', k ->> 'neden', ((k ->> 'ilk')::date = test.hafta() + 20)) from test.kamp_oku() k$$, '3 Okul yoğundu t');
select test.ret('listede olmayan neden yazılmaz', $$select public.kamp_yaz(test.kampi(), '{"neden": "Hastaydı"}')$$);
select test.ret('tempo sınırı', $$select public.kamp_yaz(test.kampi(), '{"tempo": 9}')$$);
select test.olur('video çıkarır', $$select public.kamp_yaz(test.kampi(), jsonb_build_object('cikan', jsonb_build_array(test.video('liste000002'))))$$);
select test.deger('... kampta 1 video', $$select jsonb_array_length(test.kamp_oku() -> 'videolar')::text$$, '1');
select test.ret('son video çıkmaz', $$select public.kamp_yaz(test.kampi(), jsonb_build_object('cikan', jsonb_build_array(test.video('liste000001'))))$$);
select test.ol('sevgi');
select test.satir('kalanı biten kamp veliden kalkar', $$select 1 from public.veli_kamplari(test.k('elif')) where ad = 'Yeni kamp'$$, 0);
select test.ol('deniz');
select test.olur('geri koyar', $$select public.kamp_yaz(test.kampi(), jsonb_build_object('giren', jsonb_build_array(test.video('liste000002'))))$$);
select test.olur('yerine başka video koyar', $$select public.kamp_yaz(test.kampi(), jsonb_build_object('yerine', jsonb_build_object(test.video('liste000002'), test.video('liste000004'))))$$);
select test.deger('... konusu ve sırası aynı', $$select concat_ws(' ', x ->> 'konu', x ->> 'no') from jsonb_array_elements(test.kamp_oku() -> 'videolar') x where x ->> 'id' = test.video('liste000004')::text$$, 'Onaylı konu 2');
select test.ret('kampta olan video ikinci kez girmez', $$select public.kamp_yaz(test.kampi(), jsonb_build_object('yerine', jsonb_build_object(test.video('liste000004'), test.video('liste000001'))))$$);
select test.olur('durdurur', $$select public.kamp_yaz(test.kampi(), '{"durdu": true}')$$);
select test.olur('takıldığı yeri sorar', $$select public.kamp_yaz(test.kampi(), jsonb_build_object('soruldu', gizli.bugun()), 'Hangi dakikada takıldın?')$$);
select test.satir('... mesaj gider', $$select 1 from public.mesaj where govde = 'Hangi dakikada takıldın?'$$, 1);
select test.olur('yeni kurulan kamp geri alınır', $$select public.kamp_sil(public.kamp_kur(test.kur('{"ad": "Vazgeçilen"}')))$$);
select test.satir('... kalmaz', $$select 1 from public.ogrenci_kamp where ad = 'Vazgeçilen'$$, 0);

-- 6. YouTube bilgisi 30 günden eski tutulmaz.
select test.sahne();
update public.kamp_video set youtube_yenilendi_at = now() - interval '26 days' where youtube_id like 'liste%';
select sunucu.kamp_listesi_yaz(test.k('deniz'), 'v:kullanilmaz', 'Tek', '', jsonb_build_array(test.v('kullanilmaz')));
update public.kamp_video set youtube_yenilendi_at = now() - interval '26 days' where youtube_id = 'kullanilmaz';
select test.deger('günü yaklaşan videolar sorulur', $$select string_agg(x, ',' order by x) from sunucu.eskiyen_videolar() x$$, 'liste000001,liste000002,liste000003,liste000004');
select test.satir('kullanılmayan liste silinir', $$select 1 from public.kamp where youtube_listesi = 'v:kullanilmaz'$$, 0);
select sunucu.videolari_yenile(array['liste000001', 'liste000004'], jsonb_build_array(test.v('liste000001', 'Son ad', false)));
select test.deger('yanıt gelmeyen video kalkmıştır', $$select string_agg(youtube_id, ',') from public.kamp_video where kalkti_at is not null$$, 'liste000004');
select test.deger('gelenin bilgisi yenilenir', $$select baslik || ' ' || gomulebilir from public.kamp_video where youtube_id = 'liste000001'$$, 'Son ad false');

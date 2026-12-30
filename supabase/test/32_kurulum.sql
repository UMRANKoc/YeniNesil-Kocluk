-- Kurulum: kasadaki ayarlar kimseye görünmez, ilk yönetici yalnız bir kez açılır.
grant execute on all functions in schema test to anon, authenticated;
select test.olur('kurulum tamamlanır', $$select sunucu.kurulumu_tamamla('https://ornek.invalid/')$$);
create table test.anahtar as select sunucu.islev_ayarlari() ->> 'islev_anahtari' as a;
select test.deger('adres yazılır, anahtar uzundur', $$select (select decrypted_secret from vault.decrypted_secrets where name = 'islev_adresi') || ' ' || length(a) from test.anahtar$$, 'https://ornek.invalid/functions/v1 64');
select test.olur('yeniden çalışır', $$select sunucu.kurulumu_tamamla('https://ornek.invalid')$$);
select test.deger('anahtar aynı kalır', $$select (a = sunucu.islev_ayarlari() ->> 'islev_anahtari')::text from test.anahtar$$, 'true');
select test.deger('bildirim anahtarını ilk yazan belirler', $$select (sunucu.bildirim_anahtari_kur('acik1', 'gizli1') ->> 'acik') || ' ' || (sunucu.bildirim_anahtari_kur('acik2', 'gizli2') ->> 'gizli')$$, 'acik1 gizli1');
select test.ret('yönetici varken ilk yönetici açılmaz', $$select sunucu.ilk_yonetici('Kötü', 'Niyetli')$$);
select test.ol('elif');
select test.deger('öğrenci yalnız açık anahtarı görür', $$select public.bildirim_anahtarim()$$, 'acik1');
select test.yetkisiz('ayarları okuyamaz', $$select sunucu.islev_ayarlari()$$);
select test.yetkisiz('kasayı okuyamaz', $$select 1 from vault.decrypted_secrets$$);
select test.ol('anon');
select test.yetkisiz('girmeyen yönetici açamaz', $$select sunucu.ilk_yonetici('Kötü', 'Niyetli')$$);
select test.yetkisiz('girmeyen anahtarı da göremez', $$select public.bildirim_anahtarim()$$);

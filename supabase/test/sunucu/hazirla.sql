-- Uydurma kişilerin giriş hesapları. Veri dosyası yalnız numarayı ve adresi yazar, giriş parçası kalanını ister.
update auth.users set instance_id = '00000000-0000-0000-0000-000000000000', aud = 'authenticated', role = 'authenticated',
  email_confirmed_at = now(), raw_app_meta_data = '{"provider":"email","providers":["email"]}', raw_user_meta_data = '{}',
  created_at = now(), updated_at = now(), confirmation_token = '', recovery_token = '', email_change = '',
  email_change_token_new = '', email_change_token_current = '', phone_change = '', phone_change_token = '', reauthentication_token = '';
grant usage on schema test to service_role;
grant select on test.kisi to service_role;
notify pgrst, 'reload schema';

-- Başka deneme dosyasının kısıtlı bıraktığı veliyi açar. Yalnız bu deneme sunucusunda vardır.
create function public.deneme_kisitsiz(p_hesap uuid) returns void language sql security definer set search_path = ''
as $$ delete from gizli.kisitli where hesap_id = p_hesap $$;
grant execute on function public.deneme_kisitsiz(uuid) to service_role;

-- Hatırlatma gece gitmez; deneme her saatte çalışsın diye 6 dakika sonrası, geceyse sabah 12.00 sayılır.
alter function sunucu.hatirlatmalar(timestamptz) rename to hatirlatmalar_asil;
create function sunucu.hatirlatmalar() returns table (adres text, p256dh text, auth text, rol text, tur text, saat text, omur int) language sql set search_path = ''
as $$ select x.* from (select (now() + interval '6 minutes') at time zone 'Europe/Istanbul' as y) z, sunucu.hatirlatmalar_asil(case
  when y::time between '08:00' and '20:59' then now() + interval '6 minutes'
  else (y::date + case when y::time > '12:00' then 1 else 0 end + time '12:00') at time zone 'Europe/Istanbul' end) x $$;
revoke execute on function sunucu.hatirlatmalar() from public, anon, authenticated;
grant execute on function sunucu.hatirlatmalar() to service_role;

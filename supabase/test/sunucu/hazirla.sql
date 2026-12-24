-- Uydurma kişilerin giriş hesapları. Veri dosyası yalnız numarayı ve adresi yazar, giriş parçası kalanını ister.
update auth.users set instance_id = '00000000-0000-0000-0000-000000000000', aud = 'authenticated', role = 'authenticated',
  email_confirmed_at = now(), raw_app_meta_data = '{"provider":"email","providers":["email"]}', raw_user_meta_data = '{}',
  created_at = now(), updated_at = now(), confirmation_token = '', recovery_token = '', email_change = '',
  email_change_token_new = '', email_change_token_current = '', phone_change = '', phone_change_token = '', reauthentication_token = '';
grant usage on schema test to service_role;
grant select on test.kisi to service_role;
notify pgrst, 'reload schema';

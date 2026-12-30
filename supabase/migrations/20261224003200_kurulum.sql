-- Kurulum: işlevlerin ayarları kasada durur, gizli anahtarları kimse elle yazmaz. İlk yönetici buradan açılır.

create function sunucu.kasaya_yaz(p_ad text, p_deger text) returns void
language plpgsql security definer set search_path = ''
as $$
declare v_id uuid := (select id from vault.secrets where name = p_ad);
begin
  if v_id is null then perform vault.create_secret(p_deger, p_ad);
  else perform vault.update_secret(v_id, p_deger); end if;
end $$;

-- p_proje: https://….supabase.co. Zamanlanmış çağrının anahtarı burada üretilir, yalnız kasada durur.
create function sunucu.kurulumu_tamamla(p_proje text) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform sunucu.kasaya_yaz('islev_adresi', rtrim(p_proje, '/') || '/functions/v1');
  if not exists (select 1 from vault.secrets where name = 'islev_anahtari') then
    perform vault.create_secret(replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''), 'islev_anahtari');
  end if;
end $$;

-- site_adresi: virgülle birden çok olabilir. youtube_anahtari: yoksa koç yeni kamp getiremez.
create function sunucu.islev_ayarlari() returns jsonb
language sql stable security definer set search_path = ''
as $$
  select coalesce(jsonb_object_agg(name, decrypted_secret), '{}') from vault.decrypted_secrets
  where name in ('site_adresi', 'youtube_anahtari', 'bildirim_acik', 'bildirim_gizli', 'islev_anahtari')
$$;

-- Bildirim anahtarları bir kez yazılır: değişirse herkesin hatırlatmayı yeniden açması gerekir.
create function sunucu.bildirim_anahtari_kur(p_acik text, p_gizli text) returns jsonb
language plpgsql security definer set search_path = ''
as $$
begin
  perform pg_advisory_xact_lock(hashtext('bildirim_anahtari'));
  if not exists (select 1 from vault.secrets where name = 'bildirim_acik') then
    perform vault.create_secret(p_acik, 'bildirim_acik');
    perform vault.create_secret(p_gizli, 'bildirim_gizli');
  end if;
  return (select jsonb_build_object('acik', max(decrypted_secret) filter (where name = 'bildirim_acik'), 'gizli', max(decrypted_secret) filter (where name = 'bildirim_gizli'))
    from vault.decrypted_secrets);
end $$;

-- Tarayıcı aboneliği bu açık anahtarla açılır. Boş: hatırlatmalar daha kurulmadı.
create function public.bildirim_anahtarim() returns text
language plpgsql stable security definer set search_path = ''
as $$
begin
  perform gizli.yetki(gizli.rolum() in ('ogrenci', 'veli'));
  return (select decrypted_secret from vault.decrypted_secrets where name = 'bildirim_acik');
end $$;

-- Açan yönetici olmadığı için ilk yöneticinin bağlantısını kendisi üretmiş sayılır. Başka kimse kendi bağlantısını üretemez.
create or replace function sunucu.davet_durumu(d sunucu.davet) returns text
language sql stable set search_path = ''
as $$
  select case
    when d.kullanildi_at is not null then 'kullanilmis'
    when d.kapandi_at is not null then 'kapali'
    when d.tur in ('yedek', 'cihaz') and not exists (
      select 1 from public.hesap h where h.id = d.hesap_id and h.durum = 'acik') then 'kapali'
    when d.tur not in ('yedek', 'cihaz') and not gizli.yonetebilir(d.ureten_id, d.hesap_id)
      and not (d.ureten_id = d.hesap_id and exists (select 1 from public.hesap h where h.id = d.hesap_id and h.rol = 'yonetici' and h.durum = 'bekliyor')) then 'kapali'
    when d.bitis <= now() then 'dolmus'
    else 'gecerli' end
$$;

-- Yalnız açık yönetici yokken çalışır. Yeniden çağrılırsa bekleyen hesaba yeni bağlantı verir.
-- Bağlantı: site adresi + '#/davet/' + jeton. 72 saat geçerlidir, kullanıcı adı sorar.
create function sunucu.ilk_yonetici(p_ad text, p_soyad text) returns table (kullanici_adi text, jeton text)
language plpgsql security definer set search_path = ''
as $$
declare
  v_id uuid;
  v_ad text;
  v_jeton text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
begin
  perform pg_advisory_xact_lock(hashtext('ilk_yonetici'));
  if exists (select 1 from public.hesap where rol = 'yonetici' and durum <> 'bekliyor') then
    raise exception 'Yönetici zaten var';
  end if;
  select h.id, g.kullanici_adi into v_id, v_ad from public.hesap h join public.giris_bilgisi g on g.hesap_id = h.id where h.rol = 'yonetici' limit 1;
  if v_id is null then
    v_id := gen_random_uuid();
    v_ad := regexp_replace(split_part(gizli.sade(p_ad), ' ', 1), '[^a-z0-9]', '', 'g') || '.yonetici';
    insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
      confirmation_token, recovery_token, email_change, email_change_token_new, email_change_token_current, phone_change, phone_change_token, reauthentication_token)
    values (v_id, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', gen_random_uuid() || '@giris.invalid', '', now(),
      '{"provider": "email", "providers": ["email"]}', '{}', now(), now(), '', '', '', '', '', '', '', '');
    insert into public.hesap (id, rol, ad, soyad) values (v_id, 'yonetici', btrim(p_ad), btrim(p_soyad));
    insert into public.giris_bilgisi (hesap_id, kullanici_adi) values (v_id, v_ad);
  end if;
  update sunucu.davet d set kapandi_at = now() where d.hesap_id = v_id and d.kullanildi_at is null and d.kapandi_at is null;
  insert into sunucu.davet (ozet, hesap_id, ureten_id, tur) values (sunucu.davet_ozeti(v_jeton), v_id, v_id, 'yenileme');
  return query select v_ad, v_jeton;
end $$;

revoke execute on function sunucu.kasaya_yaz(text, text), sunucu.kurulumu_tamamla(text), sunucu.islev_ayarlari(), sunucu.bildirim_anahtari_kur(text, text), sunucu.ilk_yonetici(text, text) from public, anon, authenticated;
-- İlk yöneticiyi ve kasayı işlevler de yazamaz: yalnız veritabanının sahibi.
revoke execute on function sunucu.kasaya_yaz(text, text), sunucu.kurulumu_tamamla(text), sunucu.ilk_yonetici(text, text) from service_role;
grant execute on function sunucu.islev_ayarlari(), sunucu.bildirim_anahtari_kur(text, text) to service_role;
revoke execute on function public.bildirim_anahtarim() from public, anon;
grant execute on function public.bildirim_anahtarim() to authenticated, service_role;

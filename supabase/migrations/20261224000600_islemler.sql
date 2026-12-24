-- Ekranların çağırdığı işlemler. Satır kuralını aşan her işlem yetkiyi kendisi denetler.

create function gizli.yetki(p_var boolean) returns void
language plpgsql set search_path = ''
as $$
begin
  if p_var is not true then
    raise exception 'Bu işlem için yetkin yok' using errcode = '42501';
  end if;
end $$;

-- ---------------------------------------------------------------- hesap

create function public.durumum()
returns table (rol text, ad text, onay_bekliyor boolean, baslangic_tamam boolean, sifre_belirlendi_at timestamptz)
language sql stable security definer set search_path = ''
as $$
  select h.rol, h.ad, h.rol = 'ogrenci' and o.koc_onayi_at is null, coalesce(b.bitti, false),
    -- Kişi, şifresinin kendi bilgisi dışında yenilendiğini buradan görür.
    (select max(d.kullanildi_at) from sunucu.davet d where d.hesap_id = h.id)
  from public.hesap h
  left join public.ogrenci o on o.id = h.id
  left join public.baslangic_yaniti b on b.ogrenci_id = h.id
  where h.id = auth.uid() and gizli.rolum() is not null
$$;

create function public.tum_cihazlardan_cik() returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform gizli.yetki(gizli.rolum() is not null);
  -- Bu saniyede açılmış oturum da kapansın diye bir sonraki saniye yazılır.
  perform gizli.oturumlari_kapat(auth.uid(), date_trunc('second', now()) + interval '1 second');
end $$;

-- "Bu öğrencim"
create function public.ogrenci_onayla(p_ogrenci uuid) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform gizli.yetki(p_ogrenci in (select gizli.ogrencilerim()));
  update public.ogrenci o set koc_onayi_at = now()
  where o.id = p_ogrenci and o.koc_onayi_at is null
    and exists (select 1 from public.hesap h where h.id = o.id and h.durum = 'acik');
end $$;

-- "Öğrencim değil": oturumlar ve bağlantılar kapanır, yeni bağlantı gerekir.
create function public.ogrenci_reddet(p_ogrenci uuid) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform gizli.yetki(p_ogrenci in (select gizli.ogrencilerim()));
  update public.ogrenci set koc_onayi_at = null where id = p_ogrenci;
  update public.hesap set durum = 'bekliyor' where id = p_ogrenci and durum <> 'pasif';
  perform gizli.oturumlari_kapat(p_ogrenci);
  update sunucu.davet set kapandi_at = now()
  where hesap_id = p_ogrenci and kullanildi_at is null and kapandi_at is null;
end $$;

create function gizli.hesabi_yonetir(p_hesap uuid) returns boolean
language sql stable security definer set search_path = ''
as $$ select gizli.personel_mi() and gizli.yonetebilir(auth.uid(), p_hesap) $$;

create function public.hesap_kapat(p_hesap uuid) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform gizli.yetki(gizli.hesabi_yonetir(p_hesap));
  update public.hesap set durum = 'pasif' where id = p_hesap;
  perform gizli.oturumlari_kapat(p_hesap);
  update sunucu.davet set kapandi_at = now()
  where hesap_id = p_hesap and kullanildi_at is null and kapandi_at is null;
end $$;

-- Yeniden açılan hesap yeni bağlantı bekler.
create function public.hesap_yeniden_ac(p_hesap uuid) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform gizli.yetki(gizli.hesabi_yonetir(p_hesap));
  update public.hesap set durum = 'bekliyor' where id = p_hesap and durum = 'pasif';
end $$;

create function public.koc_ata(p_ogrenci uuid, p_koc uuid) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform gizli.yetki(gizli.yonetici_mi());
  update public.ogrenci set koc_id = p_koc where id = p_ogrenci;
end $$;

-- Var olan veli hesabını kardeşe bağlar. Koç yalnız kendi öğrencileri ve velileri arasında yapabilir.
create function public.veli_bagla(p_veli uuid, p_ogrenci uuid) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform gizli.yetki(gizli.hesabi_yonetir(p_veli) and p_ogrenci in (select gizli.yonettigim()));
  insert into public.veli_ogrenci (veli_id, ogrenci_id) values (p_veli, p_ogrenci)
  on conflict (veli_id, ogrenci_id) do update set koptu_at = null;
end $$;

create function public.veli_ayir(p_veli uuid, p_ogrenci uuid) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform gizli.yetki(p_ogrenci in (select gizli.yonettigim()));
  update public.veli_ogrenci set koptu_at = now(), ogrenci_izni_at = null
  where veli_id = p_veli and ogrenci_id = p_ogrenci and koptu_at is null;
end $$;

-- Bağlantı ve veli kodu yalnız bir kez, burada döner. Önceki bağlantı kapanır.
create function public.davet_uret(p_hesap uuid)
returns table (jeton text, tur text, bitis timestamptz, veli_kodu text)
language plpgsql security definer set search_path = ''
as $$
declare
  h public.hesap;
  v_jeton text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
  v_tur text;
  v_kod text;
  v_bitis timestamptz;
begin
  perform gizli.yetki(gizli.hesabi_yonetir(p_hesap));
  select * into h from public.hesap x where x.id = p_hesap for update;
  if h.durum = 'pasif' then
    raise exception 'Hesap kapalı';
  end if;
  if h.rol = 'ogrenci' and exists (
    select 1 from public.ogrenci o where o.id = h.id and o.veli_onayi_gerekli
  ) and not gizli.riza_var(h.id, 'hesap_acma') then
    raise exception 'Önce veli onayı gerekiyor';
  end if;
  v_tur := case when h.durum = 'bekliyor' and h.rol in ('ogrenci', 'veli') then h.rol else 'yenileme' end;
  if v_tur = 'veli' then
    v_kod := lpad((('x' || substr(encode(sha256(convert_to(gen_random_uuid()::text, 'UTF8')), 'hex'), 1, 15))::bit(60)::bigint % 1000000)::text, 6, '0');
  end if;
  update sunucu.davet d set kapandi_at = now()
  where d.hesap_id = h.id and d.kullanildi_at is null and d.kapandi_at is null;
  insert into sunucu.davet as d (ozet, hesap_id, ureten_id, tur, kod_ozeti)
  values (sunucu.davet_ozeti(v_jeton), h.id, auth.uid(), v_tur, sunucu.davet_ozeti(v_jeton || v_kod))
  returning d.bitis into v_bitis;
  delete from sunucu.giris_istegi g where g.hesap_id = h.id;
  insert into public.islem_kaydi (yapan_id, tablo, islem, kayit_id) values (auth.uid(), 'davet', v_tur, h.id::text);
  return query select v_jeton, v_tur, v_bitis, v_kod;
end $$;

-- Koç kendi öğrenci ve velilerinin isteğini, yönetici 24 saati aşanı ve koçlarınkini görür.
create function public.giris_istekleri() returns table (hesap_id uuid, ilk_at timestamptz, sayi int)
language sql stable security definer set search_path = ''
as $$
  select g.hesap_id, g.ilk_at, g.sayi
  from sunucu.giris_istegi g join public.hesap h on h.id = g.hesap_id
  where case when gizli.yonetici_mi()
    then h.rol in ('koc', 'yonetici') or g.ilk_at < now() - interval '24 hours'
    else gizli.hesabi_yonetir(g.hesap_id) end
$$;

-- ---------------------------------------------------------------- izinler

create function public.riza_ver(p_ogrenci uuid, p_metin uuid) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_tur text := (select tur from public.metin where id = p_metin and yayin_at <= now());
begin
  perform gizli.yetki(v_tur is not null and (
    case when (select veli_onayi_gerekli from public.ogrenci where id = p_ogrenci)
      then p_ogrenci in (select gizli.velisi_oldugum())
      else p_ogrenci = gizli.ben_ogrenci() end
  ));
  insert into public.riza (ogrenci_id, veren_id, metin_id, tur) values (p_ogrenci, auth.uid(), p_metin, v_tur)
  on conflict (ogrenci_id, tur) where geri_alindi_at is null do nothing;
end $$;

-- Hesap onayı geri alınırsa öğrencinin hesabı kapanır.
create function public.riza_geri_al(p_ogrenci uuid, p_tur text) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform gizli.yetki(
    case when (select veli_onayi_gerekli from public.ogrenci where id = p_ogrenci)
      then p_ogrenci in (select gizli.velisi_oldugum())
      else p_ogrenci = gizli.ben_ogrenci() end
  );
  update public.riza set geri_alindi_at = now()
  where ogrenci_id = p_ogrenci and tur = p_tur and geri_alindi_at is null;
  if p_tur = 'hesap_acma' and found then
    update public.hesap set durum = 'pasif' where id = p_ogrenci;
    perform gizli.oturumlari_kapat(p_ogrenci);
  end if;
end $$;

-- 18 yaşını doldurmuş öğrenci velisinin görmesine izin verir veya izni geri alır.
create function public.veliye_izin(p_veli uuid, p_ver boolean) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform gizli.yetki(gizli.ben_ogrenci() is not null);
  update public.veli_ogrenci set ogrenci_izni_at = case when p_ver then now() end
  where veli_id = p_veli and ogrenci_id = gizli.ben_ogrenci();
end $$;

-- ---------------------------------------------------------------- program

-- "Yanıtlara baktım"
create function public.baslangic_bakildi(p_ogrenci uuid) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform gizli.yetki(p_ogrenci in (select gizli.yonettigim()));
  update public.baslangic_yaniti set koc_bakti_at = clock_timestamp() where ogrenci_id = p_ogrenci;
end $$;

create function public.program_gonder(p_program uuid) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform gizli.yetki((select ogrenci_id from public.haftalik_program where id = p_program) in (select gizli.yonettigim()));
  if not exists (select 1 from public.gorev where program_id = p_program and silindi_at is null) then
    raise exception 'Programda görev yok';
  end if;
  update public.haftalik_program set gonderildi_at = now() where id = p_program and gonderildi_at is null;
end $$;

-- Gün sonuna dek ve öğrenci açmadıysa.
create function public.program_geri_al(p_program uuid) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform gizli.yetki((select ogrenci_id from public.haftalik_program where id = p_program) in (select gizli.yonettigim()));
  update public.haftalik_program set gonderildi_at = null
  where id = p_program and ogrenci_acti_at is null
    and (gonderildi_at at time zone 'Europe/Istanbul')::date = gizli.bugun();
  if not found then
    raise exception 'Program artık geri alınamaz';
  end if;
end $$;

create function public.program_acildi(p_program uuid) returns void
language sql security definer set search_path = ''
as $$
  update public.haftalik_program set ogrenci_acti_at = now()
  where id = p_program and ogrenci_id = gizli.ben_ogrenci()
    and gonderildi_at is not null and ogrenci_acti_at is null
$$;

-- Günü geçmiş işi ileri taşır: eskisi kayıtta kalır, yenisi devir sayısıyla açılır. En çok 2.
create function public.gorev_devret(p_gorev uuid, p_gun date, p_soru int default null) returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  g public.gorev;
  v_program uuid;
  v_yeni uuid;
begin
  select * into g from public.gorev where id = p_gorev for update;
  perform gizli.yetki(g.ogrenci_id in (select gizli.yonettigim()));
  if g.gun >= gizli.bugun() or p_gun < gizli.bugun() then
    raise exception 'Yalnız günü geçmiş görev, bugüne veya ileriye devredilir';
  end if;
  if g.devir_sayisi >= 2 then
    raise exception 'Bu görev 2 kez devredildi; böl, değiştir veya sil';
  end if;
  if g.silindi_at is not null
    or exists (select 1 from public.gorev where onceki_id = g.id and silindi_at is null)
    or exists (select 1 from public.gorev_isareti where gorev_id = g.id and (durum = 'yapildi' or kontrol_at is not null)) then
    raise exception 'Bu görev devredilemez';
  end if;
  insert into public.haftalik_program (ogrenci_id, hafta_basi)
  values (g.ogrenci_id, date_trunc('week', p_gun)::date)
  on conflict (ogrenci_id, hafta_basi) do nothing;
  select id into v_program from public.haftalik_program
  where ogrenci_id = g.ogrenci_id and hafta_basi = date_trunc('week', p_gun)::date;
  insert into public.gorev (program_id, ogrenci_id, gun, tur, ders_id, konu_id, baslik, kaynak, kitap_test_id,
    video_id, soru_sayisi, sure_dk, neden, onceki_id, devir_sayisi)
  values (v_program, g.ogrenci_id, p_gun, g.tur, g.ders_id, g.konu_id, g.baslik, g.kaynak, g.kitap_test_id,
    g.video_id, coalesce(p_soru, g.soru_sayisi), g.sure_dk, g.neden, g.id, g.devir_sayisi + 1)
  returning id into v_yeni;
  return v_yeni;
end $$;

-- ---------------------------------------------------------------- velinin gördüğü

-- Öğrenci velinin ekranını önizleyebilir, koç da görür.
create function gizli.veli_ekrani(p_ogrenci uuid) returns boolean
language sql stable security definer set search_path = ''
as $$
  select coalesce(p_ogrenci in (select gizli.cocuklarim())
    or p_ogrenci = gizli.ben_ogrenci()
    or p_ogrenci in (select gizli.yonettigim()), false)
$$;

-- Haftanın gönderildiği andaki planı.
create function public.veli_haftalik_plan(p_ogrenci uuid, p_hafta date)
returns table (gun date, ders text, konu text, tur text, soru_sayisi int, sure_dk int)
language sql stable security definer set search_path = ''
as $$
  select x.gun, x.ders, x.konu, x.tur, x.soru_sayisi, x.sure_dk
  from public.haftalik_program p
  cross join lateral jsonb_to_recordset(p.veli_plani)
    as x (gun date, ders text, konu text, tur text, soru_sayisi int, sure_dk int)
  where p.ogrenci_id = p_ogrenci and p.hafta_basi = p_hafta and p.gonderildi_at is not null
    and gizli.veli_ekrani(p_ogrenci)
$$;

-- Sayılar öğrenciye haftanın bittiği pazartesi 08.00'de, veliye 18.00'de açılır, koçta hep açıktır.
-- Erken açılırsa her gün bakan veli günlük dökümü çıkarabilir. Öğrenci "acilis" ile veliden önce görür.
create function public.veli_haftalik_ozet(p_ogrenci uuid, p_hafta date)
returns table (
  gonderildi date, aciklama text, acilis timestamptz, acildi boolean, planlanan int,
  yapilan int, sonucu_girilmedi int, yarim int, devredilen int, cikarilan int, mazeretli int, islenmeyen int, bekleyen int
)
language sql stable security definer set search_path = ''
as $$
  with p as (
    select hp.*, x.acilis, x.acilis <= now() as acildi
    from public.haftalik_program hp
    cross join lateral (
      select case gizli.rolum()
        when 'veli' then (hp.hafta_basi + 7 + time '18:00') at time zone 'Europe/Istanbul'
        when 'ogrenci' then (hp.hafta_basi + 7 + time '08:00') at time zone 'Europe/Istanbul'
        else hp.gonderildi_at end as acilis
    ) x
    where hp.ogrenci_id = p_ogrenci and hp.hafta_basi = p_hafta and hp.gonderildi_at is not null
      and gizli.veli_ekrani(p_ogrenci)
  ), g as (
    -- Aynı hafta içinde devredilen iş bir kez sayılır. Günü gelmeden silinen iş sayılmaz.
    select case
      when x.silindi_at is not null then 'cikarildi'
      when i.durum in ('mazeretli', 'islenmedi') then i.durum
      when i.durum = 'yapildi' and x.tur in ('test', 'deneme') and i.dogru is null then 'sonucsuz'
      when i.durum = 'yapildi' then 'yapildi'
      when i.durum = 'yarim' then 'yarim'
      when exists (select 1 from public.gorev y where y.onceki_id = x.id and y.silindi_at is null) then 'devredildi'
      else 'bekliyor' end as durum
    from p join public.gorev x on x.program_id = p.id
    left join public.gorev_isareti i on i.gorev_id = x.id
    where (x.silindi_at is null or (x.silindi_at at time zone 'Europe/Istanbul')::date > x.gun)
      and not exists (
        select 1 from public.gorev y where y.onceki_id = x.id and y.program_id = x.program_id and y.silindi_at is null
      )
  ), s as (
    select count(*)::int as hepsi, coalesce(jsonb_object_agg(durum, n) filter (where durum is not null), '{}') as say
    from (select durum, count(*) over (partition by durum) as n from g) x
  )
  select (p.gonderildi_at at time zone 'Europe/Istanbul')::date,
    case when gizli.rolum() <> 'veli' or gizli.veliye_acilis(greatest(p.gonderildi_at, p.aciklama_at)) <= now() then p.aciklama end,
    p.acilis, p.acildi,
    -- Açılana dek gönderilen plandaki sayı: aradaki fark, hafta içinde silineni ele verir.
    case when p.acildi then s.hepsi else jsonb_array_length(p.veli_plani) end,
    case when p.acildi then coalesce((s.say ->> 'yapildi')::int, 0) end,
    case when p.acildi then coalesce((s.say ->> 'sonucsuz')::int, 0) end,
    case when p.acildi then coalesce((s.say ->> 'yarim')::int, 0) end,
    case when p.acildi then coalesce((s.say ->> 'devredildi')::int, 0) end,
    case when p.acildi then coalesce((s.say ->> 'cikarildi')::int, 0) end,
    case when p.acildi then coalesce((s.say ->> 'mazeretli')::int, 0) end,
    case when p.acildi then coalesce((s.say ->> 'islenmedi')::int, 0) end,
    case when p.acildi then coalesce((s.say ->> 'bekliyor')::int, 0) end
  from p, s
$$;

-- ---------------------------------------------------------------- deneme

-- Denemeyi ve derslerini birlikte yazar; boş deneme girilemez.
create function public.deneme_kaydet(p_ogrenci uuid, p_sablon uuid, p_ad text, p_tarih date, p_dersler jsonb)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_id uuid;
begin
  perform gizli.yetki(coalesce(p_ogrenci = gizli.ben_ogrenci(), false) or p_ogrenci in (select gizli.yonettigim()));
  if p_tarih > gizli.bugun() then
    raise exception 'Deneme tarihi ileride olamaz';
  end if;
  insert into public.deneme (ogrenci_id, sablon_id, ad, tarih) values (p_ogrenci, p_sablon, p_ad, p_tarih)
  returning id into v_id;
  insert into public.deneme_ders (deneme_id, ogrenci_id, ders_id, dogru, yanlis, bos)
  select v_id, p_ogrenci, x.ders_id, x.dogru, x.yanlis, x.bos
  from jsonb_to_recordset(p_dersler) as x (ders_id uuid, dogru int, yanlis int, bos int);
  if not found then
    raise exception 'En az bir ders gir';
  end if;
  return v_id;
end $$;

-- Öğrenci 24 saati beklemeden kendisi paylaşır.
create function public.deneme_paylas(p_deneme uuid) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  update public.deneme set veliye_acik_at = now()
  where id = p_deneme and ogrenci_id = gizli.ben_ogrenci() and silindi_at is null and veliye_acik_at > now();
end $$;

-- ---------------------------------------------------------------- mesaj, randevu, yoklama

-- Kutuyu bulur, yoksa açar. p_veli yalnız koç için gereklidir.
create function public.yazisma_ac(p_ogrenci uuid, p_veli uuid default null) returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_veli uuid;
  v_koc uuid := (select koc_id from public.ogrenci where id = p_ogrenci);
  v_id uuid;
begin
  if p_ogrenci = gizli.ben_ogrenci() then
    v_veli := null;
  elsif p_ogrenci in (select gizli.cocuklarim()) then
    v_veli := auth.uid();
  else
    perform gizli.yetki(p_ogrenci in (select gizli.ogrencilerim()));
    perform gizli.yetki(p_veli is null or exists (
      select 1 from public.veli_ogrenci where veli_id = p_veli and ogrenci_id = p_ogrenci and koptu_at is null));
    v_veli := p_veli;
  end if;
  insert into public.yazisma (ogrenci_id, koc_id, veli_id) values (p_ogrenci, v_koc, v_veli)
  on conflict (ogrenci_id, koc_id, veli_id) do nothing;
  select id into v_id from public.yazisma
  where ogrenci_id = p_ogrenci and koc_id = v_koc and veli_id is not distinct from v_veli;
  return v_id;
end $$;

create function public.randevu_al(p_saat uuid, p_ogrenci uuid) returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  s public.uygun_saat;
  v_id uuid;
begin
  perform gizli.yetki(coalesce(p_ogrenci = gizli.ben_ogrenci(), false) or p_ogrenci in (select gizli.cocuklarim()));
  select u.* into s from public.uygun_saat u
  join public.ogrenci o on o.koc_id = u.koc_id and o.id = p_ogrenci
  where u.id = p_saat for update of u;
  if not found or s.dolu or s.baslangic <= now() then
    raise exception 'Bu saat artık uygun değil';
  end if;
  update public.uygun_saat set dolu = true where id = s.id;
  insert into public.randevu (ogrenci_id, koc_id, veli_id, uygun_saat_id, baslangic, bitis)
  values (p_ogrenci, s.koc_id, case when gizli.rolum() = 'veli' then auth.uid() end, s.id, s.baslangic, s.bitis)
  returning id into v_id;
  return v_id;
end $$;

create function gizli.randevularim() returns setof uuid
language sql stable security definer set search_path = ''
as $$
  select r.id from public.randevu r
  where (r.veli_id is null and r.ogrenci_id = gizli.ben_ogrenci())
    or (r.veli_id = auth.uid() and r.ogrenci_id in (select gizli.cocuklarim()))
    or (r.koc_id = auth.uid() and r.ogrenci_id in (select gizli.ogrencilerim()))
$$;

create function public.randevu_iptal(p_randevu uuid) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_saat uuid;
begin
  perform gizli.yetki(p_randevu in (select gizli.randevularim()));
  update public.randevu set durum = 'iptal' where id = p_randevu and durum = 'planli' and baslangic > now()
  returning uygun_saat_id into v_saat;
  if not found then
    raise exception 'Bu randevu artık iptal edilemez';
  end if;
  update public.uygun_saat set dolu = false where id = v_saat;
end $$;

create function public.yoklama_bekleyen() returns table (id uuid, ogrenci_id uuid, hafta_basi date, gonderildi_at timestamptz)
language sql stable security definer set search_path = ''
as $$
  select y.id, y.ogrenci_id, y.hafta_basi, y.gonderildi_at from public.yoklama y
  where y.ogrenci_id in (select gizli.ogrencilerim()) and gizli.riza_var(y.ogrenci_id, 'yoklama')
    and not exists (select 1 from public.yoklama_karari k where k.yoklama_id = y.id)
$$;

-- Önce bakış kaydedilir, sonra yanıt döner. Yönetici ve veli okuyamaz.
create function public.yoklama_oku(p_yoklama uuid)
returns table (ogrenci_id uuid, hafta_basi date, uyku int, stres int, odak int, motivasyon int)
language plpgsql security definer set search_path = ''
as $$
begin
  -- İzin geri alındıysa eski yanıtlar da okunamaz.
  perform gizli.yetki((
    select y.ogrenci_id in (select gizli.ogrencilerim()) and gizli.riza_var(y.ogrenci_id, 'yoklama')
    from public.yoklama y where y.id = p_yoklama
  ));
  insert into public.yoklama_goruntuleme (yoklama_id, goren_id) values (p_yoklama, auth.uid());
  return query select y.ogrenci_id, y.hafta_basi, y.uyku, y.stres, y.odak, y.motivasyon
    from public.yoklama y where y.id = p_yoklama;
end $$;

create function public.yoklama_karar_ver(p_yoklama uuid, p_karar text) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform gizli.yetki((select y.ogrenci_id from public.yoklama y where y.id = p_yoklama) in (select gizli.ogrencilerim()));
  insert into public.yoklama_karari (yoklama_id, karar) values (p_yoklama, p_karar)
  on conflict (yoklama_id) do update set karar = excluded.karar, karar_at = now();
end $$;

-- ---------------------------------------------------------------- paketler (giriş yapmadan da)

create function public.acik_paketler()
returns table (id uuid, ad text, sure_ay int, gorusme_sayisi int, dahil text[], tutar_kurus bigint)
language sql stable security definer set search_path = ''
as $$
  select p.id, p.ad, p.sure_ay, p.gorusme_sayisi, p.dahil, f.tutar_kurus
  from public.paket p
  cross join lateral (
    select x.tutar_kurus from public.paket_fiyati x
    where x.paket_id = p.id and x.gecerli_at <= now() order by x.gecerli_at desc, x.eklendi_at desc limit 1
  ) f
  where p.gorunurluk = 'acik'
    and (select a.deger = 'true'::jsonb from public.ayar a where a.anahtar = 'fiyat_listesi_acik')
  order by p.sira
$$;

create function public.baglantili_paket(p_kod uuid)
returns table (id uuid, ad text, sure_ay int, gorusme_sayisi int, dahil text[], tutar_kurus bigint)
language sql stable security definer set search_path = ''
as $$
  select p.id, p.ad, p.sure_ay, p.gorusme_sayisi, p.dahil, f.tutar_kurus
  from public.paket p
  cross join lateral (
    select x.tutar_kurus from public.paket_fiyati x
    where x.paket_id = p.id and x.gecerli_at <= now() order by x.gecerli_at desc, x.eklendi_at desc limit 1
  ) f
  where p.baglanti_kodu = p_kod and p.gorunurluk = 'baglanti'
$$;

-- Randevu ekranları: üç tür yer, davet, taşıma, geri alma. Okuma randevularim(), yazma randevu_yap() ile.
-- Tabloya doğrudan ulaşılmaz: konu ve not veliye, koçun son bir dakikadaki değişikliği karşı tarafa gitmez.

insert into public.ayar (anahtar, deger) values
  -- Dakika: görüşme, ara, katılma düğmesi kaç dakika önce açılır ve sonra kapanır, bu kadar az kala boşalan yer açılmaz.
  ('randevu', '{"sure": 15, "ara": 5, "once_ac": 15, "sonra_kapat": 10, "en_gec": 1260, "davet_saat": 24, "kapali_dk": 120}');

create function gizli.randevu_ayari(p_ad text) returns int
language sql stable security definer set search_path = ''
as $$ select (deger ->> p_ad)::int from public.ayar where anahtar = 'randevu' $$;

-- Koçun Meet ya da Zoom adresi. Randevunun kendi adresi varsa o geçerlidir.
create table public.gorusme_odasi (
  koc_id uuid primary key default auth.uid() references public.hesap (id) on delete cascade,
  baglanti text not null check (baglanti ~ '^https://'),
  yedek_baglanti text check (yedek_baglanti ~ '^https://')
);

-- "Yer açılınca haber ver"
create table public.randevu_bekleyen (
  hesap_id uuid primary key references public.hesap (id) on delete cascade,
  an timestamptz not null default now()
);

-- Koçun izni. Bugünlük ya da hafta sonuna kadar; süresi bitince kendiliğinden kalkar.
create table public.koc_izni (
  koc_id uuid primary key references public.hesap (id) on delete cascade,
  sure text not null check (sure in ('bugun', 'hafta')),
  baslangic date not null,
  bitis date not null check (bitis >= baslangic)
);

create function gizli.izinli(p_koc uuid, p_gun date) returns boolean
language sql stable security definer set search_path = ''
as $$ select exists (select 1 from public.koc_izni where koc_id = p_koc and p_gun between baslangic and bitis) $$;

alter table public.uygun_saat
  -- Koçun koyacağı, öğrenciye açık ya da veliye açık.
  add column kime text not null default 'ogrenci' check (kime in ('koc', 'ogrenci', 'veli'));

alter table public.randevu
  drop constraint randevu_durum_check,
  add constraint randevu_durum_check check (durum in ('planli', 'yapildi', 'davet', 'iptal', 'koc_iptal', 'olmadi', 'reddedildi', 'dustu')),
  add column tur text not null default 'koc' check (tur in ('sabit', 'ogrenci', 'koc', 'veli')),
  add column kime text check (kime in ('koc', 'ogrenci', 'veli')),
  add column katilan text check (katilan in ('veli', 'birlikte')),
  add column konu text check (length(konu) <= 200),
  add column yardim text check (yardim in ('ara', 'yedek', 'rahat')),
  add column veli_yanit text check (veli_yanit in ('tamam', 'uymuyor', 'degisti')),
  -- Değişmeden önceki yeri ve durumu: geri almak ve karşı tarafa eskisini söylemek için.
  add column onceki jsonb,
  add column yeni boolean not null default false,
  -- Koçun değişikliği karşı tarafa bu anda görünür.
  add column bildirim_at timestamptz,
  add column davet_at timestamptz,
  add column yedek_baglanti text check (yedek_baglanti ~ '^https://'),
  add constraint randevu_veli_check check ((tur = 'veli') = (veli_id is not null) and (tur = 'veli' or katilan is null));

drop index public.randevu_tek_saat;
create unique index randevu_tek_saat on public.randevu (uygun_saat_id) where durum in ('planli', 'davet');

alter table public.gorusme_notu
  drop column sonraki_tarih,
  add column sonraki text,
  add constraint gorusme_notu_boy check (greatest(length(karar), length(odev), length(sonraki)) <= 2000);

create or replace function gizli.saati_bosalt() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if old.durum in ('planli', 'davet') then
    update public.uygun_saat set dolu = false where id = old.uygun_saat_id;
  end if;
  return null;
end $$;

-- ---------------------------------------------------------------- yer alma ve bırakma

create function gizli.yer_al(p_koc uuid, p_yer uuid, p_kime text) returns public.uygun_saat
language sql security definer set search_path = ''
as $$
  update public.uygun_saat set dolu = true
  where id = p_yer and koc_id = p_koc and kime = p_kime and not dolu and baslangic > now()
    and not gizli.izinli(koc_id, (baslangic at time zone 'Europe/Istanbul')::date)
  returning *
$$;

-- Görüşmeye az kaldıysa ya da gün tatilse yer yeniden açılmaz.
create function gizli.yer_birak(r public.randevu) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if r.durum not in ('planli', 'davet')
    or r.baslangic - now() <= make_interval(mins => gizli.randevu_ayari('kapali_dk'))
    or exists (select 1 from public.tatil where gun = (r.baslangic at time zone 'Europe/Istanbul')::date) then
    return;
  end if;
  insert into public.uygun_saat (koc_id, baslangic, bitis, kime)
  values (r.koc_id, r.baslangic, r.bitis, coalesce(r.kime, case r.tur when 'sabit' then 'koc' else r.tur end))
  on conflict (koc_id, baslangic) do update set dolu = false, kime = excluded.kime;
end $$;

create function gizli.randevu_eskisi(r public.randevu) returns jsonb
language sql immutable set search_path = ''
as $$ select jsonb_build_object('baslangic', r.baslangic, 'bitis', r.bitis, 'durum', r.durum, 'kime', r.kime, 'saat', r.uygun_saat_id) $$;

-- Süresi geçen davet düşer, yeri açılır. Yanıtsız tatil önerisi, taşınmayı bekleyen görüşmeye döner.
create function gizli.davetleri_dusur(p_koc uuid) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  r public.randevu;
begin
  for r in
    select * from public.randevu where koc_id = p_koc and durum = 'davet'
      and davet_at < now() - make_interval(hours => gizli.randevu_ayari('davet_saat'))
    for update skip locked
  loop
    perform gizli.yer_birak(r);
    if r.onceki is null then
      update public.randevu set durum = 'dustu' where id = r.id;
    else
      update public.randevu set durum = r.onceki ->> 'durum', kime = r.onceki ->> 'kime', uygun_saat_id = (r.onceki ->> 'saat')::uuid,
        baslangic = (r.onceki ->> 'baslangic')::timestamptz, bitis = (r.onceki ->> 'bitis')::timestamptz, onceki = null, davet_at = null
      where id = r.id;
    end if;
  end loop;
end $$;

-- ---------------------------------------------------------------- okuma

drop policy koc on public.gorusme_notu;
drop policy oku on public.randevu;
drop policy ekle on public.randevu;
drop policy duzenle on public.randevu;
drop policy oku on public.uygun_saat;
drop policy ekle on public.uygun_saat;
drop policy sil on public.uygun_saat;
revoke all on public.randevu, public.gorusme_notu, public.uygun_saat from anon, authenticated;
drop function public.randevu_al(uuid, uuid);
drop function public.randevu_iptal(uuid);
drop function gizli.randevularim();

alter table public.gorusme_odasi enable row level security;
alter table public.randevu_bekleyen enable row level security;
revoke all on public.gorusme_odasi, public.randevu_bekleyen from anon, authenticated;
grant select, insert (koc_id, baglanti, yedek_baglanti), update (baglanti, yedek_baglanti), delete on public.gorusme_odasi to authenticated;
create policy benim on public.gorusme_odasi for all to authenticated
  using (koc_id = auth.uid() and (select gizli.rolum()) = 'koc') with check (koc_id = auth.uid() and (select gizli.rolum()) = 'koc');
alter table public.koc_izni enable row level security;
revoke all on public.koc_izni from anon, authenticated;
grant select on public.koc_izni to authenticated;
create policy oku on public.koc_izni for select to authenticated using (
  (koc_id = auth.uid() and (select gizli.rolum()) = 'koc') or koc_id in (select gizli.koclarim()) or (select gizli.yonetici_mi())
);
grant all on public.gorusme_odasi, public.randevu_bekleyen, public.koc_izni to service_role;

-- Kişiye yalnız kendininki, görebileceği kadarıyla gider.
create function public.randevularim() returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_rol text := gizli.rolum();
  v_ben uuid := gizli.ben_ogrenci();
  v_cocuklar uuid[] := array(select gizli.tam_cocuklarim());
  v_koclar uuid[] := case when v_rol = 'koc' then array[auth.uid()] else array(select distinct koc_id from public.ogrenci where id = v_ben or id = any (v_cocuklar)) end;
  v_liste jsonb;
  v_birlikte boolean;
begin
  perform gizli.yetki(v_rol = 'koc' or v_ben is not null or v_rol = 'veli');
  perform gizli.davetleri_dusur(k) from unnest(v_koclar) k;

  with r as (
    select x.*, coalesce(x.bildirim_at > now(), false) and x.onceki is not null and v_rol <> 'koc' as sakli from public.randevu x
    where x.koc_id = any (v_koclar) and x.baslangic > now() - interval '90 days' and case v_rol
      when 'koc' then x.ogrenci_id in (select gizli.ogrencilerim())
      when 'ogrenci' then x.ogrenci_id = v_ben
      else x.ogrenci_id = any (v_cocuklar) and (x.veli_id = auth.uid() or x.tur <> 'veli') end
  ), g as (
    -- Koçun daha bildirilmeyen değişikliğinde eskisi görünür.
    select r.*, case when sakli then (onceki ->> 'baslangic')::timestamptz else baslangic end as bas,
      case when sakli then onceki ->> 'durum' else durum end as hal,
      v_rol = 'veli' and tur <> 'veli' as cocugun
    from r
  )
  select coalesce(jsonb_agg(jsonb_build_object(
      'id', g.id, 'ogrenci_id', g.ogrenci_id, 'ad', h.ad, 'sinif', o.sinif, 'sube', o.sube, 'yuz_yuze', g.yuz_yuze,
      'baslangic', g.bas, 'tur', g.tur, 'durum', g.hal
    ) || case when g.cocugun then '{}' else jsonb_strip_nulls(jsonb_build_object(
      'kime', case when g.sakli then g.onceki ->> 'kime' else g.kime end, 'veli_id', g.veli_id, 'katilan', g.katilan,
      'yardim', case when v_rol <> 'veli' or g.tur = 'veli' then g.yardim end, 'veli_yanit', g.veli_yanit,
      'onceki', case when not g.sakli then g.onceki end, 'yeni', g.yeni and not g.sakli, 'davet_at', g.davet_at,
      'bildirim_at', case when not g.sakli then g.bildirim_at end,
      'konu', case when v_rol <> 'veli' then g.konu end,
      -- Veliyle yapılan görüşmenin notu koçundur.
      'not', case when v_rol = 'koc' or (v_rol = 'ogrenci' and g.tur <> 'veli') then to_jsonb(n) - 'randevu_id' end,
      'telefon', case when v_rol = 'koc' then (select i.telefon from public.iletisim i where i.hesap_id = coalesce(g.veli_id, g.ogrenci_id)) end
    )) || case when (g.bas at time zone 'Europe/Istanbul')::date = gizli.bugun() and not g.yuz_yuze and g.hal = 'planli'
        and (v_rol <> 'ogrenci' or g.katilan is distinct from 'veli')
      then jsonb_build_object('baglanti', coalesce(g.baglanti, d.baglanti), 'yedek_baglanti', coalesce(g.yedek_baglanti, d.yedek_baglanti)) else '{}' end
    end order by g.bas), '[]'),
    coalesce(bool_or(g.katilan = 'birlikte'), false)
  into v_liste, v_birlikte
  from g join public.ogrenci o on o.id = g.ogrenci_id join public.hesap h on h.id = o.id
  left join public.gorusme_notu n on n.randevu_id = g.id
  left join public.gorusme_odasi d on d.koc_id = g.koc_id
  where not g.cocugun or g.hal in ('planli', 'yapildi', 'iptal', 'koc_iptal');

  return jsonb_build_object(
    'randevular', v_liste,
    'yerler', (select coalesce(jsonb_agg(jsonb_build_object('id', u.id, 'baslangic', u.baslangic, 'kime', u.kime) order by u.baslangic), '[]')
      from public.uygun_saat u where u.koc_id = any (v_koclar) and not u.dolu and u.baslangic > now()
        and not gizli.izinli(u.koc_id, (u.baslangic at time zone 'Europe/Istanbul')::date)
        and (v_rol = 'koc' or u.kime = v_rol or (v_birlikte and u.kime = 'veli'))),
    'koc', (select string_agg(concat_ws(' ', h.ad, nullif(h.soyad, '')), ', ') from public.hesap h where h.id = any (v_koclar)),
    'bekliyor', exists (select 1 from public.randevu_bekleyen b where b.hesap_id = auth.uid()
      and b.an >= date_trunc('week', gizli.bugun()::timestamp) at time zone 'Europe/Istanbul'));
end $$;

-- ---------------------------------------------------------------- yazma

-- İptal ve geri alınabilirlik koçun izninde de aynıdır.
create function gizli.randevu_iptali(r public.randevu, p_koc boolean) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform gizli.yer_birak(r);
  if p_koc and r.durum = 'davet' and r.onceki is null then
    -- Yanıtlanmamış davet iz bırakmadan kalkar.
    update public.randevu set durum = 'iptal' where id = r.id;
    delete from public.randevu where id = r.id;
    return;
  end if;
  update public.randevu set durum = case when p_koc then 'koc_iptal' else 'iptal' end, onceki = gizli.randevu_eskisi(r),
    yardim = null, bildirim_at = case when p_koc then now() + interval '1 minute' end
  where id = r.id;
end $$;

create function public.izin_yaz(p_sure text) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_bitis date := case p_sure when 'bugun' then gizli.bugun() when 'hafta' then date_trunc('week', gizli.bugun())::date + 6 end;
  r public.randevu;
begin
  perform gizli.yetki(gizli.rolum() = 'koc');
  perform pg_advisory_xact_lock(hashtextextended('randevu' || auth.uid(), 0));
  delete from public.koc_izni where koc_id = auth.uid();
  if p_sure is null then return; end if;
  if v_bitis is null then raise exception 'İzin süresi anlaşılmadı'; end if;
  insert into public.koc_izni (koc_id, sure, baslangic, bitis) values (auth.uid(), p_sure, gizli.bugun(), v_bitis);
  -- O süredeki görüşmeler iptal olur.
  for r in
    select * from public.randevu where koc_id = auth.uid() and durum in ('planli', 'davet') and baslangic > now()
      and (baslangic at time zone 'Europe/Istanbul')::date <= v_bitis for update
  loop
    perform gizli.randevu_iptali(r, true);
  end loop;
end $$;

-- Ekrandaki işin aynısı (src/servis/tipler.ts, RandevuIsi). false: yer dolu ya da buna hakkı yok, hiçbir şey değişmedi.
create function public.randevu_yap(p_is jsonb) returns boolean
language plpgsql security definer set search_path = ''
as $$
declare
  v_is text := p_is ->> 'tur';
  v_rol text := gizli.rolum();
  v_koc boolean := v_rol = 'koc';
  v_id uuid := (p_is ->> 'id')::uuid;
  v_ogrenci uuid;
  v_koc_id uuid;
  r public.randevu;
  s public.uygun_saat;
  o public.ogrenci;
  x jsonb;
  v_bas timestamptz;
  v_dk int;
begin
  perform gizli.yetki(v_koc or gizli.ben_ogrenci() is not null or (v_rol = 'veli' and not gizli.kisitli_mi()));
  if v_is = 'bekle' then
    insert into public.randevu_bekleyen (hesap_id) values (auth.uid()) on conflict (hesap_id) do update set an = now();
    return true;
  end if;

  -- Hangi öğrenci, hangi koç
  if v_is in ('al', 'davet') then
    v_ogrenci := case when v_is = 'davet' then (p_is ->> 'ogrenciId')::uuid when v_rol = 'veli' then (p_is ->> 'cocuk')::uuid else gizli.ben_ogrenci() end;
    perform gizli.yetki(case when v_is = 'davet' then v_ogrenci in (select gizli.ogrencilerim())
      when v_rol = 'veli' then v_ogrenci in (select gizli.tam_cocuklarim()) else not v_koc end);
  elsif v_is in ('yerAc', 'tasi') then
    perform gizli.yetki(v_koc);
  else
    select * into r from public.randevu where id = v_id;
    -- Kendi kaydı olmayanı bulamaz.
    perform gizli.yetki(found and case v_rol
      when 'koc' then r.koc_id = auth.uid() and r.ogrenci_id in (select gizli.ogrencilerim())
      when 'veli' then r.veli_id = auth.uid() and r.ogrenci_id in (select gizli.tam_cocuklarim())
      else r.ogrenci_id = gizli.ben_ogrenci() and (r.tur <> 'veli' or r.katilan = 'birlikte') end);
    v_ogrenci := r.ogrenci_id;
  end if;
  v_koc_id := case when v_koc then auth.uid() when r.id is not null then r.koc_id else (select koc_id from public.ogrenci where id = v_ogrenci) end;
  -- Koçun takvimini aynı anda tek kişi değiştirir.
  perform pg_advisory_xact_lock(hashtextextended('randevu' || v_koc_id, 0));
  perform gizli.davetleri_dusur(v_koc_id);
  if r.id is not null then
    select * into r from public.randevu where id = v_id for update;
    if not found then return false; end if;
  end if;

  if v_is in ('al', 'davet') then
    -- Yanıtı gelmeyen istek yeniden gelirse ikinci randevu açılmaz.
    if exists (select 1 from public.randevu where id = v_id) then
      return exists (select 1 from public.randevu where id = v_id and ogrenci_id = v_ogrenci and koc_id = v_koc_id);
    end if;
    select * into o from public.ogrenci where id = v_ogrenci;
    if v_is = 'al' and exists (
      -- Sabit saat dışında kişi başına bir açık randevu. Veli ile öğrencinin hakkı ayrıdır.
      select 1 from public.randevu y where y.durum in ('planli', 'davet') and y.tur <> 'sabit'
        and y.bitis + make_interval(mins => gizli.randevu_ayari('sonra_kapat')) >= now()
        and case when v_rol = 'veli' then y.veli_id = auth.uid() else y.ogrenci_id = v_ogrenci and y.tur <> 'veli' end
    ) then
      return false;
    end if;
    if v_rol = 'veli' and (p_is ->> 'katilan') is null then raise exception 'Kimin katılacağını seçin'; end if;
    s := gizli.yer_al(v_koc_id, (p_is ->> 'yer')::uuid, v_rol);
    if s.id is null then return false; end if;
    insert into public.randevu (id, ogrenci_id, koc_id, veli_id, uygun_saat_id, baslangic, bitis, yuz_yuze, tur, kime, katilan, konu, durum, davet_at)
    values (v_id, v_ogrenci, v_koc_id, case when v_rol = 'veli' then auth.uid() end, s.id, s.baslangic, s.bitis,
      -- Dershaneli öğrenciyle kurumda, dershanesizle ve veliyle görüntülü görüşülür.
      v_rol <> 'veli' and o.sube is not null, v_rol, s.kime, case when v_rol = 'veli' then p_is ->> 'katilan' end,
      case when v_rol <> 'veli' then nullif(btrim(p_is ->> 'konu'), '') end,
      case when v_koc then 'davet' else 'planli' end, case when v_koc then now() end);
    delete from public.randevu_bekleyen where hesap_id = auth.uid();
    return true;
  end if;

  if v_is = 'yerAc' then
    if jsonb_array_length(p_is -> 'saatler') > 60 or not (p_is ->> 'tarih')::date between gizli.bugun() and gizli.bugun() + 90 then
      raise exception 'Bu günlere yer açılamaz';
    end if;
    for x in select jsonb_array_elements(p_is -> 'saatler') loop
      if x #>> '{}' !~ '^([01][0-9]|2[0-3])[.][0-5][0-9]$' then raise exception 'Saat anlaşılmadı'; end if;
      v_dk := split_part(x #>> '{}', '.', 1)::int * 60 + split_part(x #>> '{}', '.', 2)::int;
      v_bas := ((p_is ->> 'tarih')::date + make_interval(mins => v_dk)) at time zone 'Europe/Istanbul';
      -- Dolu saatin ve arasının üstüne yer açılmaz.
      continue when v_bas <= now() or v_dk + gizli.randevu_ayari('sure') > gizli.randevu_ayari('en_gec') or exists (
        select 1 from (
          select baslangic from public.uygun_saat where koc_id = v_koc_id and not dolu
          union all select baslangic from public.randevu where koc_id = v_koc_id and durum in ('planli', 'davet')
        ) y where abs(extract(epoch from y.baslangic - v_bas)) < 60 * (gizli.randevu_ayari('sure') + gizli.randevu_ayari('ara')));
      insert into public.uygun_saat (koc_id, baslangic, bitis, kime)
      values (v_koc_id, v_bas, v_bas + make_interval(mins => gizli.randevu_ayari('sure')), p_is ->> 'kime')
      on conflict (koc_id, baslangic) do update set dolu = false, kime = excluded.kime;
    end loop;
    return true;
  end if;

  if v_is = 'tasi' then
    begin
      for x in select jsonb_array_elements(p_is -> 'oneriler') loop
        select * into r from public.randevu where id = (x ->> 'id')::uuid and koc_id = v_koc_id and ogrenci_id in (select gizli.ogrencilerim()) for update;
        if not found then raise exception using errcode = 'YN001'; end if;
        s := gizli.yer_al(v_koc_id, (x ->> 'yer')::uuid, 'koc');
        if s.id is null then raise exception using errcode = 'YN001'; end if;
        update public.randevu set onceki = gizli.randevu_eskisi(r), uygun_saat_id = s.id, baslangic = s.baslangic, bitis = s.bitis, kime = s.kime,
          durum = 'davet', davet_at = now(), bildirim_at = null where id = r.id;
      end loop;
    exception when sqlstate 'YN001' then
      -- Biri dolduysa hiçbiri taşınmaz.
      return false;
    end;
    return true;
  end if;

  if v_is = 'degistir' then
    if not v_koc and r.durum in ('planli', 'davet') and r.bitis + make_interval(mins => gizli.randevu_ayari('sonra_kapat')) < now() then
      return false;
    end if;
    s := gizli.yer_al(v_koc_id, (p_is ->> 'yer')::uuid, case when v_koc then 'koc' when r.tur = 'veli' then 'veli' else 'ogrenci' end);
    if s.id is null then return false; end if;
    perform gizli.yer_birak(r);
    update public.randevu set onceki = gizli.randevu_eskisi(r), uygun_saat_id = s.id, baslangic = s.baslangic, bitis = s.bitis, kime = s.kime,
      durum = 'planli', davet_at = null, yardim = null, bildirim_at = case when v_koc then now() + interval '1 minute' end,
      yeni = case when r.tur = 'veli' then v_rol <> 'veli' else r.yeni end,
      veli_yanit = case when r.tur <> 'veli' then r.veli_yanit when v_rol = 'ogrenci' then 'degisti' end
    where id = r.id;
  elsif v_is = 'iptal' then
    if r.durum = 'yapildi' then return false; end if;
    perform gizli.randevu_iptali(r, v_koc);
  elsif v_is = 'gorusemedik' then
    perform gizli.yetki(v_koc);
    update public.randevu set durum = 'olmadi', onceki = gizli.randevu_eskisi(r), yardim = null, bildirim_at = now() + interval '1 minute' where id = r.id;
  elsif v_is = 'geriAl' then
    if r.onceki is null then return true; end if;
    -- Herkes yalnız kendi değişikliğini geri alır.
    if v_koc <> (r.bildirim_at is not null) then return false; end if;
    v_bas := (r.onceki ->> 'baslangic')::timestamptz;
    if r.onceki ->> 'durum' in ('planli', 'davet') then
      if exists (select 1 from public.randevu y where y.koc_id = v_koc_id and y.id <> r.id and y.durum in ('planli', 'davet') and y.baslangic = v_bas) then
        return false;
      end if;
      update public.uygun_saat set dolu = true where koc_id = v_koc_id and baslangic = v_bas;
    end if;
    if v_bas <> r.baslangic or r.onceki ->> 'durum' not in ('planli', 'davet') then perform gizli.yer_birak(r); end if;
    update public.randevu set durum = r.onceki ->> 'durum', kime = r.onceki ->> 'kime', baslangic = v_bas, bitis = (r.onceki ->> 'bitis')::timestamptz,
      uygun_saat_id = coalesce((select u.id from public.uygun_saat u where u.koc_id = v_koc_id and u.baslangic = v_bas), (r.onceki ->> 'saat')::uuid),
      onceki = null, bildirim_at = null, yeni = false where id = r.id;
  elsif v_is = 'yanit' then
    perform gizli.yetki(v_rol = 'ogrenci');
    if p_is ->> 'yanit' in ('uygun', 'istemiyorum') then
      if r.durum <> 'davet' then return false; end if;
      if p_is ->> 'yanit' = 'uygun' then
        update public.randevu set durum = 'planli', davet_at = null, onceki = null where id = r.id;
      else
        perform gizli.yer_birak(r);
        update public.randevu set durum = 'reddedildi', onceki = gizli.randevu_eskisi(r), yeni = true, bildirim_at = null where id = r.id;
      end if;
    else
      perform gizli.yetki(r.tur = 'veli' and p_is ->> 'yanit' in ('tamam', 'uymuyor'));
      update public.randevu set veli_yanit = p_is ->> 'yanit', yeni = p_is ->> 'yanit' = 'uymuyor' where id = r.id;
    end if;
  elsif v_is = 'yardim' then
    update public.randevu set yardim = p_is ->> 'ne' where id = r.id;
  elsif v_is = 'gordum' then
    update public.randevu set yeni = false where id = r.id;
  elsif v_is = 'gorustum' then
    perform gizli.yetki(v_koc);
    if r.durum not in ('planli', 'olmadi', 'yapildi') then return false; end if;
    update public.randevu set durum = 'yapildi', yardim = null, bildirim_at = case when r.durum = 'planli' then r.bildirim_at end,
      onceki = case when r.durum = 'planli' then r.onceki end where id = r.id;
  elsif v_is = 'not' then
    perform gizli.yetki(v_koc);
    insert into public.gorusme_notu (randevu_id, karar, odev, sonraki)
    values (r.id, p_is #>> '{not,karar}', p_is #>> '{not,odev}', p_is #>> '{not,sonraki}')
    on conflict (randevu_id) do update set karar = excluded.karar, odev = excluded.odev, sonraki = excluded.sonraki;
    update public.randevu set yardim = null where id = r.id;
  else
    raise exception 'Tanınmayan iş';
  end if;
  return true;
end $$;

revoke execute on function public.randevularim(), public.randevu_yap(jsonb), public.izin_yaz(text) from public, anon;
grant execute on function public.randevularim(), public.randevu_yap(jsonb), public.izin_yaz(text) to authenticated, service_role;

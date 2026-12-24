-- "Bu haftan nasıl?": günler sabit değildir, haftadan haftaya değişir. Dershaneye hiç gidilmeyebilir.
--
-- Tek kayıt vardır: öğrenci + tarih. Öğrenci de koç da aynı satırı yazar, son yazan geçerlidir.
-- Satırı olmayan gün, öğrencinin aynı gün için verdiği son yanıtı devralır; o da yoksa koçun girdiği
-- ders programına göre "Dershanem var" ya da "Çalışırım", pazar "Dinlenme" sayılır.
-- Veli günleri göremez, yalnız haftalık görev sayılarını görür.

-- Haftanın gününe bağlı eski kayıtların yerini alır.
drop table public.calisma_gunu;
drop table public.program_gunu;
drop function gizli.gun_kurali();
alter table public.baslangic_yaniti
  drop column okul_durumu, drop column dershane, drop column dershane_gunleri, drop column gunler;

insert into public.ayar (anahtar, deger) values
  -- Günde en çok kaç görev. derssiz: o hafta hiç dershane günü yoksa.
  ('gunluk_sinir', '{
    "LGS":   {"ders": 2, "okul": 3, "hafta_sonu": 3, "derssiz_okul": 3, "derssiz_hafta_sonu": 3},
    "YKS":   {"ders": 2, "okul": 3, "hafta_sonu": 4, "derssiz_okul": 4, "derssiz_hafta_sonu": 5},
    "mezun": {"ders": 3, "okul": 6, "hafta_sonu": 6, "derssiz_okul": 6, "derssiz_hafta_sonu": 6}
  }');

create table public.ogrenci_gunu (
  ogrenci_id uuid not null references public.ogrenci (id) on delete cascade,
  gun date not null,
  -- Geçerli olan. calisir, dershane, az, calisamaz öğrencinin seçenekleridir; dinlenmeyi koç verir.
  secim text not null check (secim in ('calisir', 'dershane', 'az', 'calisamaz', 'dinlenme')),
  -- Öğrencinin kendi yanıtı. Koç değiştirse de durur; sonraki haftaya yalnız bu geçer.
  ogrenci_secimi text check (ogrenci_secimi in ('calisir', 'dershane', 'az', 'calisamaz', 'dinlenme')),
  -- site: haftada bir gün boş kalsın diye konan dinlenme.
  yazan text not null check (yazan in ('ogrenci', 'koc', 'site')),
  degisti_at timestamptz not null default now(),
  primary key (ogrenci_id, gun),
  check (yazan <> 'ogrenci' or secim = ogrenci_secimi)
);

-- Satırı yoksa öğrenci o hafta yanıtlamamıştır.
create table public.hafta_yaniti (
  ogrenci_id uuid not null references public.ogrenci (id) on delete cascade,
  hafta_basi date not null check (extract(isodow from hafta_basi) = 1),
  -- ayni: karttaki "Aynı". boyle: ekrandaki "Günlerim böyle". belirsiz: "Henüz bilmiyorum".
  yanit text not null check (yanit in ('ayni', 'boyle', 'belirsiz')),
  yanit_at timestamptz not null default now(),
  primary key (ogrenci_id, hafta_basi)
);

-- Koçun değişikliği, dinlenme kaydırması ve tatil karışmadan öğrencinin günü.
create function gizli.ogrencinin_gunu(p_ogrenci uuid, p_gun date) returns text
language sql stable security definer set search_path = ''
as $$
  select coalesce(
    (select g.ogrenci_secimi from public.ogrenci_gunu g
     where g.ogrenci_id = p_ogrenci and g.ogrenci_secimi is not null
       and g.gun <= p_gun and extract(isodow from g.gun) = extract(isodow from p_gun)
     order by g.gun desc limit 1),
    case
      when exists (select 1 from public.dershane_dersi d
        where d.ogrenci_id = p_ogrenci and d.gun = extract(isodow from p_gun)) then 'dershane'
      when extract(isodow from p_gun) = 7 then 'dinlenme'
      else 'calisir' end)
$$;

create function gizli.hafta_gunleri(p_ogrenci uuid, p_hafta date)
returns table (gun date, secim text, yazan text, ogrenci_secimi text)
language sql stable security definer set search_path = ''
as $$
  with g as (
    select d.gun, x.yazan, y.secim as ogrencinin,
      case when t.gun is not null and x.yazan is distinct from 'koc' then 'tatil' else coalesce(x.secim, y.secim) end as secim
    from (select p_hafta + i as gun from generate_series(0, 6) i) d
    left join public.tatil t on t.gun = d.gun
    left join public.ogrenci_gunu x on x.ogrenci_id = p_ogrenci and x.gun = d.gun
    cross join lateral (select gizli.ogrencinin_gunu(p_ogrenci, d.gun) as secim) y
  ), bos as (
    -- Haftada en az bir gün boş kalır: cumartesi, olmazsa ilk "Çalışırım", o da yoksa pazar.
    select coalesce(
      (select g.gun from g where g.secim = 'calisir' order by g.gun <> p_hafta + 5, g.gun limit 1), p_hafta + 6) as gun
    where not exists (select 1 from g where g.secim in ('dinlenme', 'calisamaz'))
  )
  select g.gun, case when b.gun is not null then 'dinlenme' else g.secim end,
    case when b.gun is not null then 'site' else g.yazan end, g.ogrencinin
  from g left join bos b on b.gun = g.gun
$$;

create function gizli.dershaneli(p_ogrenci uuid) returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from generate_series(-1, 1) h
    cross join lateral gizli.hafta_gunleri(p_ogrenci, date_trunc('week', gizli.bugun())::date + 7 * h) g
    where g.secim = 'dershane')
$$;

-- Haftam ve program ekranı buradan okur. secim tatil de olabilir. yazan boşsa gün devralınmıştır.
create function public.haftanin_gunleri(p_ogrenci uuid, p_hafta date)
returns table (gun date, secim text, yazan text, ogrenci_secimi text, sinir int)
language sql stable security definer set search_path = ''
as $$
  with g as (
    select x.*, bool_or(x.secim = 'dershane') over () as dersli, extract(isodow from x.gun) >= 6 as hafta_sonu
    from gizli.hafta_gunleri(p_ogrenci, date_trunc('week', p_hafta)::date) x
    where p_ogrenci = gizli.ben_ogrenci() or p_ogrenci in (select gizli.yonettigim())
  ), s as (
    select a.deger -> case when o.sinif = 'mezun' then 'mezun' else o.sinav end as tablo
    from public.ogrenci o, public.ayar a where o.id = p_ogrenci and a.anahtar = 'gunluk_sinir'
  )
  select g.gun, g.secim, g.yazan, g.ogrenci_secimi,
    case g.secim
      when 'dershane' then (s.tablo ->> 'ders')::int
      when 'calisir' then n.sinir
      when 'az' then n.sinir / 2
      else 0 end
  from g cross join s
  cross join lateral (select (s.tablo ->> (case when g.dersli then '' else 'derssiz_' end
    || case when g.hafta_sonu then 'hafta_sonu' else 'okul' end))::int as sinir) n
  order by g.gun
$$;

-- p_gunler: [{"gun": "2026-12-29", "secim": "az"}]. Koçta boş seçim "Geri al"dır, öğrencinin yanıtına döner.
create function public.gunleri_yaz(p_ogrenci uuid, p_gunler jsonb) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_ogrenci boolean := coalesce(p_ogrenci = gizli.ben_ogrenci(), false);
  v_bu_hafta date := date_trunc('week', gizli.bugun())::date;
  v_bos date;
  x record;
begin
  perform gizli.yetki(v_ogrenci or p_ogrenci in (select gizli.yonettigim()));
  if jsonb_array_length(p_gunler) > 14 then
    raise exception 'En çok iki hafta birlikte yazılır';
  end if;
  perform 1 from public.ogrenci where id = p_ogrenci for update;

  -- Sitenin koyduğu dinlenme günü, seçimler değişince baştan hesaplanır.
  delete from public.ogrenci_gunu g
  where g.ogrenci_id = p_ogrenci and g.yazan = 'site' and g.gun > gizli.bugun() and g.ogrenci_secimi is null;
  update public.ogrenci_gunu g set secim = g.ogrenci_secimi, yazan = 'ogrenci'
  where g.ogrenci_id = p_ogrenci and g.yazan = 'site' and g.gun > gizli.bugun();

  for x in select * from jsonb_to_recordset(p_gunler) as r (gun date, secim text) loop
    if x.gun is null or x.gun > v_bu_hafta + 27 then
      raise exception 'Bu gün seçilemez';
    end if;
    if v_ogrenci then
      if x.gun <= gizli.bugun() then
        raise exception 'Bugünü ve geçmişi değiştiremezsin';
      end if;
      if exists (select 1 from public.tatil t where t.gun = x.gun) then
        raise exception 'Resmî tatil değiştirilmez';
      end if;
      if x.secim is null or (x.secim = 'dinlenme' and extract(isodow from x.gun) <> 7) then
        raise exception 'Dinlenme gününü koçun değiştirir';
      end if;
      insert into public.ogrenci_gunu (ogrenci_id, gun, secim, ogrenci_secimi, yazan)
      values (p_ogrenci, x.gun, x.secim, x.secim, 'ogrenci')
      on conflict (ogrenci_id, gun) do update
        set secim = excluded.secim, ogrenci_secimi = excluded.ogrenci_secimi, yazan = 'ogrenci', degisti_at = now();
    else
      if x.gun < gizli.bugun() then
        raise exception 'Geçmiş gün değiştirilemez';
      end if;
      if x.secim is null then
        delete from public.ogrenci_gunu g where g.ogrenci_id = p_ogrenci and g.gun = x.gun and g.ogrenci_secimi is null;
        update public.ogrenci_gunu g set secim = g.ogrenci_secimi, yazan = 'ogrenci', degisti_at = now()
        where g.ogrenci_id = p_ogrenci and g.gun = x.gun and g.yazan = 'koc';
      else
        insert into public.ogrenci_gunu (ogrenci_id, gun, secim, yazan) values (p_ogrenci, x.gun, x.secim, 'koc')
        on conflict (ogrenci_id, gun) do update set secim = excluded.secim, yazan = 'koc', degisti_at = now();
      end if;
    end if;
  end loop;

  -- Süren haftada boş kalacak gün geçmişte kaldıysa ileride bir gün boşaltılır, yoksa pazar boş kalır.
  select h.gun into v_bos from gizli.hafta_gunleri(p_ogrenci, v_bu_hafta) h where h.yazan = 'site' and h.gun <= gizli.bugun();
  if found and gizli.bugun() < v_bu_hafta + 6 then
    select coalesce(min(h.gun) filter (where h.secim = 'calisir'), v_bu_hafta + 6) into v_bos
    from gizli.hafta_gunleri(p_ogrenci, v_bu_hafta) h where h.gun > gizli.bugun();
    insert into public.ogrenci_gunu (ogrenci_id, gun, secim, yazan) values (p_ogrenci, v_bos, 'dinlenme', 'site')
    on conflict (ogrenci_id, gun) do update set secim = 'dinlenme', yazan = 'site', degisti_at = now();
  end if;
end $$;

-- "Aynı", "Günlerim böyle", "Henüz bilmiyorum". Değişen günler birlikte gönderilir.
create function public.haftayi_yanitla(p_hafta date, p_yanit text, p_gunler jsonb default '[]') returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_ben uuid := gizli.ben_ogrenci();
  v_bu_hafta date := date_trunc('week', gizli.bugun())::date;
begin
  perform gizli.yetki(v_ben is not null);
  if p_hafta is null or p_hafta not in (v_bu_hafta, v_bu_hafta + 7) then
    raise exception 'Yalnız bu hafta ve gelecek hafta yanıtlanır';
  end if;
  if exists (select 1 from jsonb_to_recordset(p_gunler) as r (gun date) where r.gun not between p_hafta and p_hafta + 6) then
    raise exception 'Gün bu haftada değil';
  end if;
  perform public.gunleri_yaz(v_ben, p_gunler);
  insert into public.hafta_yaniti (ogrenci_id, hafta_basi, yanit) values (v_ben, p_hafta, p_yanit)
  on conflict (ogrenci_id, hafta_basi) do update set yanit = excluded.yanit, yanit_at = now();
  insert into public.baslangic_yaniti (ogrenci_id, bitti) values (v_ben, true)
  on conflict (ogrenci_id) do update set bitti = true where not public.baslangic_yaniti.bitti;
  if p_yanit <> 'belirsiz' then
    -- Onayladığı günler sabitlenir: bu hafta sonradan değişen gün, yanıtlanmış haftayı değiştirmesin.
    insert into public.ogrenci_gunu (ogrenci_id, gun, secim, ogrenci_secimi, yazan)
    select v_ben, d.gun, y.secim, y.secim, 'ogrenci'
    from (select p_hafta + i as gun from generate_series(0, 6) i) d
    cross join lateral (select gizli.ogrencinin_gunu(v_ben, d.gun) as secim) y
    where d.gun > gizli.bugun() and not exists (select 1 from public.tatil t where t.gun = d.gun)
    on conflict (ogrenci_id, gun) do update set ogrenci_secimi = excluded.ogrenci_secimi
      where public.ogrenci_gunu.ogrenci_secimi is null;
  end if;
end $$;

-- ---------------------------------------------------------------- değişen işlemler

-- Gün yalnız koça ve yöneticiye döner: boş günler veliye "Çalışamam"ı ele verir.
-- Öğrenci de veli ekranının aynısını görür.
create or replace function public.veli_haftalik_plan(p_ogrenci uuid, p_hafta date)
returns table (gun date, ders text, konu text, tur text, soru_sayisi int, sure_dk int)
language sql stable security definer set search_path = ''
as $$
  select case when gizli.personel_mi() then x.gun end, x.ders, x.konu, x.tur, x.soru_sayisi, x.sure_dk
  from public.haftalik_program p
  cross join lateral jsonb_to_recordset(p.veli_plani)
    as x (gun date, ders text, konu text, tur text, soru_sayisi int, sure_dk int)
  where p.ogrenci_id = p_ogrenci and p.hafta_basi = p_hafta and p.gonderildi_at is not null
    and gizli.veli_ekrani(p_ogrenci)
  order by 1, x.ders, x.konu, x.tur, x.soru_sayisi, x.sure_dk
$$;

-- "Dershaneli": geçen, bu veya gelecek hafta en az bir dershane günü olan.
create or replace function gizli.duyuru_kisileri(p_kime text, p_kapsam text) returns table (hesap_id uuid, ogrenci_id uuid)
language sql stable security definer set search_path = ''
as $$
  select k.hesap_id, o.id
  from public.ogrenci o
  join public.hesap h on h.id = o.id and h.durum = 'acik'
  cross join lateral (
    select o.id as hesap_id where p_kime = 'ogrenci'
    union all
    select vo.veli_id from public.veli_ogrenci vo join public.hesap v on v.id = vo.veli_id and v.durum = 'acik'
    where p_kime = 'veli' and vo.ogrenci_id = o.id and vo.koptu_at is null
      and (o.veli_onayi_gerekli or vo.ogrenci_izni_at is not null)
  ) k
  where o.id in (select gizli.ogrencilerim())
    and case p_kapsam when 'hepsi' then true when 'dershaneli' then gizli.dershaneli(o.id) when 'dershanesiz' then not gizli.dershaneli(o.id) end
$$;

alter table public.ogrenci drop column dershane;

-- Okul durumunu koç, hesabı açarken girer.
create or replace function sunucu.hesap_ac(
  p_yapan uuid, p_id uuid, p_rol text, p_ad text, p_soyad text, p_ogrenci jsonb default '{}'
) returns text
language plpgsql set search_path = ''
as $$
declare
  v_rol text := (select rol from public.hesap where id = p_yapan and durum = 'acik');
  v_kok text;
  v_ad text;
  v_no int := 1;
  v_ogrenci uuid;
begin
  if v_rol is null or v_rol not in ('koc', 'yonetici')
    or (v_rol = 'koc' and p_rol not in ('ogrenci', 'veli')) then
    raise exception 'Bu hesabı açma yetkisi yok' using errcode = '42501';
  end if;
  if v_rol = 'koc' and (p_ogrenci ->> 'veli_onayi_gerekli')::boolean is false then
    raise exception 'Veli onayını yalnız yönetici kaldırabilir' using errcode = '42501';
  end if;

  v_kok := regexp_replace(split_part(gizli.sade(p_ad), ' ', 1), '[^a-z0-9]', '', 'g') || '.' || case p_rol
    when 'ogrenci' then left(regexp_replace(gizli.sade(p_soyad), '[^a-z0-9]', '', 'g'), 1)
      || right(p_ogrenci ->> 'sinav_yili', 2)
    when 'veli' then 'v' || to_char(gizli.bugun(), 'YY')
    when 'koc' then 'koc'
    else 'yonetici' end;
  perform pg_advisory_xact_lock(hashtext('kullanici_adi'));
  v_ad := v_kok;
  while exists (select 1 from public.giris_bilgisi where kullanici_adi = v_ad) loop
    v_no := v_no + 1;
    v_ad := v_kok || '-' || v_no;
  end loop;

  insert into public.hesap (id, rol, ad, soyad) values (p_id, p_rol, btrim(p_ad), btrim(p_soyad));
  insert into public.giris_bilgisi (hesap_id, kullanici_adi) values (p_id, v_ad);

  if p_rol = 'ogrenci' then
    insert into public.ogrenci (id, koc_id, veli_onayi_gerekli, sinav, sinav_yili, sinif, sube, alan, program, hedef, okul_durumu)
    values (
      p_id,
      case when v_rol = 'koc' then p_yapan else (p_ogrenci ->> 'koc_id')::uuid end,
      coalesce((p_ogrenci ->> 'veli_onayi_gerekli')::boolean, true),
      p_ogrenci ->> 'sinav', (p_ogrenci ->> 'sinav_yili')::int, p_ogrenci ->> 'sinif',
      p_ogrenci ->> 'sube', p_ogrenci ->> 'alan', p_ogrenci ->> 'program', p_ogrenci ->> 'hedef',
      p_ogrenci ->> 'okul_durumu'
    );
  elsif p_rol = 'veli' then
    v_ogrenci := (p_ogrenci ->> 'ogrenci_id')::uuid;
    if v_rol = 'koc' and not exists (select 1 from public.ogrenci where id = v_ogrenci and koc_id = p_yapan) then
      raise exception 'Bu öğrenci size bağlı değil' using errcode = '42501';
    end if;
    insert into public.veli_ogrenci (veli_id, ogrenci_id) values (p_id, v_ogrenci);
  end if;

  insert into public.islem_kaydi (yapan_id, tablo, islem, kayit_id, ogrenci_id)
  values (p_yapan, 'hesap', case when (p_ogrenci ->> 'veli_onayi_gerekli')::boolean is false then 'veli_onaysiz_ac' else 'insert' end,
    p_id::text, case when p_rol = 'ogrenci' then p_id else v_ogrenci end);
  return v_ad;
end $$;

-- ---------------------------------------------------------------- izinler

alter table public.ogrenci_gunu enable row level security;
alter table public.hafta_yaniti enable row level security;
grant select on public.ogrenci_gunu, public.hafta_yaniti to authenticated;
create policy oku on public.ogrenci_gunu for select to authenticated
  using (ogrenci_id = (select gizli.ben_ogrenci()) or ogrenci_id in (select gizli.yonettigim()));
create policy oku on public.hafta_yaniti for select to authenticated
  using (ogrenci_id = (select gizli.ben_ogrenci()) or ogrenci_id in (select gizli.yonettigim()));
create trigger kayit after insert or update or delete on public.ogrenci_gunu
  for each row execute function gizli.kaydet();

grant execute on function
  public.haftanin_gunleri(uuid, date), public.gunleri_yaz(uuid, jsonb), public.haftayi_yanitla(date, text, jsonb)
to authenticated;
grant all on public.ogrenci_gunu, public.hafta_yaniti to service_role;
grant execute on all functions in schema public, gizli, sunucu to service_role;

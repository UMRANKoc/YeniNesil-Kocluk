-- Hatırlatma bildirimleri: ne istendiği, hangi telefona gideceği ve sırası gelenler.
-- Kendiliğinden kimseye gitmez: kişi kendi telefonunda açar. Koça ve ortak cihaza gönderilmez.

create table gizli.hatirlatma_ayari (
  hesap_id uuid primary key references public.hesap (id) on delete cascade,
  gorev boolean not null default true,
  gorev_saati int not null default 17 check (gorev_saati between 15 and 20),
  gorusme boolean not null default true,
  mesaj boolean not null default true,
  ozet boolean not null default true
);

-- Tarayıcının verdiği adres. Bir telefon aynı anda tek hesabındır.
create table gizli.bildirim_cihazi (
  adres text primary key check (length(adres) <= 1000),
  hesap_id uuid not null references public.hesap (id) on delete cascade,
  p256dh text not null check (p256dh ~ '^[\w-]{80,100}$'),
  auth text not null check (auth ~ '^[\w-]{20,30}$'),
  an timestamptz not null default now()
);
create index on gizli.bildirim_cihazi (hesap_id);

-- Aynı hatırlatma ikinci kez gitmesin diye.
create table gizli.giden_hatirlatma (
  hesap_id uuid not null references public.hesap (id) on delete cascade,
  tur text not null,
  anahtar text not null,
  an timestamptz not null default now(),
  primary key (hesap_id, tur, anahtar)
);
alter table gizli.hatirlatma_ayari enable row level security;
alter table gizli.bildirim_cihazi enable row level security;
alter table gizli.giden_hatirlatma enable row level security;

create function public.hatirlatmalarim() returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare a gizli.hatirlatma_ayari;
begin
  perform gizli.yetki(gizli.rolum() in ('ogrenci', 'veli'));
  select * into a from gizli.hatirlatma_ayari where hesap_id = auth.uid();
  return jsonb_build_object('gorev', coalesce(a.gorev, true), 'saat', coalesce(a.gorev_saati, 17),
    'gorusme', coalesce(a.gorusme, true), 'mesaj', coalesce(a.mesaj, true), 'ozet', coalesce(a.ozet, true));
end $$;

create function public.hatirlatma_yaz(p_is jsonb) returns jsonb
language plpgsql security definer set search_path = ''
as $$
begin
  perform gizli.yetki(gizli.rolum() in ('ogrenci', 'veli'));
  case p_is ->> 'tur'
  when 'ayar' then
    insert into gizli.hatirlatma_ayari (hesap_id, gorev, gorev_saati, gorusme, mesaj, ozet)
    values (auth.uid(), (p_is ->> 'gorev')::boolean, (p_is ->> 'saat')::int, (p_is ->> 'gorusme')::boolean, (p_is ->> 'mesaj')::boolean, (p_is ->> 'ozet')::boolean)
    on conflict (hesap_id) do update set gorev = excluded.gorev, gorev_saati = excluded.gorev_saati, gorusme = excluded.gorusme, mesaj = excluded.mesaj, ozet = excluded.ozet;
  when 'cihaz' then
    -- Sunucu bu adrese istek atar: yalnız tarayıcıların bilinen bildirim sunucuları geçer.
    if coalesce(p_is ->> 'adres', '') !~ '^https://(fcm\.googleapis\.com|jmt17\.google\.com|([a-z0-9-]+\.)*push\.services\.mozilla\.com|([a-z0-9-]+\.)*push\.apple\.com|([a-z0-9-]+\.)*notify\.windows\.com)/[^\s@\\]+$' then
      raise exception 'Bu tarayıcıya hatırlatma gönderilemiyor';
    end if;
    insert into gizli.bildirim_cihazi (adres, hesap_id, p256dh, auth) values (p_is ->> 'adres', auth.uid(), p_is ->> 'p256dh', p_is ->> 'auth')
    on conflict (adres) do update set hesap_id = excluded.hesap_id, p256dh = excluded.p256dh, auth = excluded.auth, an = now();
    -- En çok 5 cihaz: eski telefon düşer.
    delete from gizli.bildirim_cihazi where adres in (
      select c.adres from gizli.bildirim_cihazi c where c.hesap_id = auth.uid() order by c.an desc, c.adres = p_is ->> 'adres' desc offset 5);
  when 'cihazSil' then
    delete from gizli.bildirim_cihazi where adres = p_is ->> 'adres' and hesap_id = auth.uid();
  else
    raise exception 'Bilinmeyen iş';
  end case;
  return public.hatirlatmalarim();
end $$;

-- Sırası gelenleri verir ve gitti sayar: iki kez gitmesindense hiç gitmemesi yeğdir.
-- Gece 21.00 - 08.00 arası boş döner. Ad, ders ya da mesaj metni hiç çıkmaz.
create function sunucu.hatirlatmalar(p_simdi timestamptz default now())
returns table (adres text, p256dh text, auth text, rol text, tur text, saat text, omur int)
language plpgsql set search_path = ''
as $$
declare
  v_yerel timestamp := p_simdi at time zone 'Europe/Istanbul';
  v_gun date := v_yerel::date;
  v_pazartesi date := date_trunc('week', v_yerel)::date;
begin
  if v_yerel::time < '08:00' or v_yerel::time >= '21:00' then return; end if;
  delete from gizli.giden_hatirlatma where an < now() - interval '40 days';
  return query
  with cihaz as (
    -- Şifre değişince eski telefona gitmez; o telefon yeniden girince kaydolur.
    select c.* from gizli.bildirim_cihazi c left join gizli.oturum o on o.hesap_id = c.hesap_id where c.an >= coalesce(o.gecerli_at, '-infinity')
  ), kisi as (
    select h.id, h.rol, coalesce(a.gorev, true) as gorev, coalesce(a.gorev_saati, 17) as gorev_saati, coalesce(a.gorusme, true) as gorusme,
      coalesce(a.mesaj, true) as mesaj, coalesce(a.ozet, true) as ozet, exists (select 1 from gizli.kisitli k where k.hesap_id = h.id) as kisitli
    from public.hesap h left join gizli.hatirlatma_ayari a on a.hesap_id = h.id
    where h.durum = 'acik' and h.rol in ('ogrenci', 'veli') and exists (select 1 from cihaz c where c.hesap_id = h.id)
  ), bag as (
    -- Kimin adına, hangi öğrenci: öğrencinin kendisi ya da velinin görebildiği çocuk.
    select k.id as hesap_id, k.id as ogrenci_id, null::uuid as veli_id from kisi k join public.ogrenci o on o.id = k.id and o.koc_onayi_at is not null where k.rol = 'ogrenci'
    union all
    select k.id, o.id, k.id from kisi k join public.veli_ogrenci vo on vo.veli_id = k.id and vo.koptu_at is null
      join public.ogrenci o on o.id = vo.ogrenci_id and (o.veli_onayi_gerekli or vo.ogrenci_izni_at is not null)
      join public.hesap h on h.id = o.id and h.durum = 'acik'
  ), aday as (
    -- Günün görevleri: seçilen saatte, işaretlenmemiş görev varsa.
    select k.id as hesap_id, 'gorev' as tur, v_gun::text as anahtar, null::text as saat, 4 * 3600 as omur
    from kisi k join bag b on b.hesap_id = k.id
    where k.rol = 'ogrenci' and k.gorev and extract(hour from v_yerel) = k.gorev_saati
      and exists (select 1 from public.gorev g join public.haftalik_program p on p.id = g.program_id and p.gonderildi_at is not null
        where g.ogrenci_id = k.id and g.gun = v_gun and g.silindi_at is null and not g.sigmadi
          and not exists (select 1 from public.gorev_isareti i where i.gorev_id = g.id))
    union all
    -- Görüşme: bir saat kala. Saati değişirse yeniden gider.
    select k.id, 'gorusme', r.id || ' ' || r.baslangic, to_char(r.baslangic at time zone 'Europe/Istanbul', 'HH24.MI'), extract(epoch from r.baslangic - p_simdi)::int
    from kisi k join bag b on b.hesap_id = k.id join public.randevu r on r.ogrenci_id = b.ogrenci_id
    where k.gorusme and not k.kisitli and r.durum = 'planli' and r.baslangic > p_simdi and r.baslangic <= p_simdi + interval '1 hour'
      and coalesce(r.bildirim_at <= p_simdi, true)
      and case when k.rol = 'veli' then r.veli_id = k.id else r.veli_id is null or (r.katilan = 'birlikte' and r.veli_yanit is distinct from 'uymuyor') end
    union all
    -- "Yer açılınca haber ver" dediği hafta içinde yer açıldı.
    select k.id, 'yer', w.an::text, null, 3600
    from kisi k join public.randevu_bekleyen w on w.hesap_id = k.id and w.an >= v_pazartesi::timestamp at time zone 'Europe/Istanbul'
    where k.gorusme and not k.kisitli and exists (select 1 from bag b join public.ogrenci o on o.id = b.ogrenci_id
      join public.uygun_saat u on u.koc_id = o.koc_id and u.kime = k.rol and not u.dolu and u.baslangic > p_simdi and u.baslangic < (v_pazartesi + 7)::timestamp at time zone 'Europe/Istanbul'
      where b.hesap_id = k.id and not gizli.izinli(u.koc_id, (u.baslangic at time zone 'Europe/Istanbul')::date))
    union all
    -- Koçun mesajı: okunana dek o kutu için bir kez. Beş dakika beklenir, belki zaten yazışıyordur.
    select k.id, 'mesaj', m.id::text, null, 12 * 3600
    from kisi k join bag b on b.hesap_id = k.id join public.yazisma y on y.ogrenci_id = b.ogrenci_id and y.veli_id is not distinct from b.veli_id
    cross join lateral (select x.id from public.mesaj x where x.yazisma_id = y.id and x.gonderen_id = y.koc_id and x.okundu_at is null and x.geri_cekildi_at is null
      order by x.gonderildi_at, x.id limit 1) m
    where k.mesaj and not k.kisitli
      and exists (select 1 from public.mesaj x where x.yazisma_id = y.id and x.gonderen_id = y.koc_id and x.okundu_at is null and x.geri_cekildi_at is null
        and x.gonderildi_at between p_simdi - interval '1 day' and p_simdi - interval '5 minutes')
    union all
    -- Haftalık özet: pazartesi 18.00. Kaç çocuğu olursa olsun bir kez.
    select k.id, 'ozet', v_pazartesi::text, null, 3 * 3600
    from kisi k where k.rol = 'veli' and k.ozet and v_gun = v_pazartesi and v_yerel::time >= '18:00'
      and exists (select 1 from bag b join public.haftalik_program p on p.ogrenci_id = b.ogrenci_id and p.hafta_basi = v_pazartesi - 7 and p.gonderildi_at is not null where b.hesap_id = k.id)
  ), giden as (
    insert into gizli.giden_hatirlatma as gh (hesap_id, tur, anahtar) select distinct a.hesap_id, a.tur, a.anahtar from aday a
    on conflict do nothing returning gh.hesap_id, gh.tur, gh.anahtar
  ), tekil as (
    -- İki kutuda birden yeni mesaj olsa da tek bildirim gider.
    select distinct on (a.hesap_id, a.tur, a.saat) a.* from aday a join giden g using (hesap_id, tur, anahtar)
  )
  select c.adres, c.p256dh, c.auth, k.rol, t.tur, t.saat,
    -- Telefon kapalıysa en geç 21.00'e dek bekler, gece çalmaz.
    greatest(60, least(t.omur, extract(epoch from v_gun + time '21:00' - v_yerel)::int))
  from tekil t join kisi k on k.id = t.hesap_id join cihaz c on c.hesap_id = t.hesap_id;
end $$;

-- Tarayıcı aboneliği bitmiş telefonlar.
create function sunucu.bildirim_cihazlari_sil(p_adresler text[]) returns void
language sql set search_path = ''
as $$ delete from gizli.bildirim_cihazi where adres = any (p_adresler) $$;

revoke all on gizli.hatirlatma_ayari, gizli.bildirim_cihazi, gizli.giden_hatirlatma from public, anon, authenticated;
grant all on gizli.hatirlatma_ayari, gizli.bildirim_cihazi, gizli.giden_hatirlatma to service_role;
revoke execute on function public.hatirlatmalarim(), public.hatirlatma_yaz(jsonb) from public, anon;
grant execute on function public.hatirlatmalarim(), public.hatirlatma_yaz(jsonb) to authenticated, service_role;
revoke execute on function sunucu.hatirlatmalar(timestamptz), sunucu.bildirim_cihazlari_sil(text[]) from public, anon, authenticated;
grant execute on function sunucu.hatirlatmalar(timestamptz), sunucu.bildirim_cihazlari_sil(text[]) to service_role;

-- 08.00 - 21.00 arası her 10 dakikada bir (UTC 5 - 17).
do $do$
begin
  if (select count(*) from pg_extension where extname in ('pg_cron', 'pg_net')) < 2 then return; end if;
  perform cron.schedule('hatirlat', '*/10 5-17 * * *', $$select sunucu.islevi_cagir('hatirlat', 'gonder')$$);
end $do$;

-- Koçun "Toplu işler" ekranı: işaretsiz ödev, sonucu eksik test, veliye açıklama, kitap onayı.

create table gizli.toplu_soru (
  koc_id uuid not null references public.hesap (id) on delete cascade,
  ogrenci_id uuid not null references public.ogrenci (id) on delete cascade,
  an timestamptz not null default now(),
  primary key (koc_id, ogrenci_id)
);
alter table gizli.toplu_soru enable row level security;

-- Son 7 günün eksikleri. Bugünkü listenin sayısı da buradan çıkar.
create function gizli.eksik_gorevler() returns table (id uuid, ogrenci_id uuid, eksik text)
language sql stable security definer set search_path = ''
as $$
  select g.id, g.ogrenci_id, case when i.gorev_id is null then 'isaret' else 'sonuc' end
  from public.gorev g join public.haftalik_program p on p.id = g.program_id and p.gonderildi_at is not null
  left join public.gorev_isareti i on i.gorev_id = g.id
  where g.ogrenci_id in (select gizli.ogrencilerim()) and g.silindi_at is null and not g.sigmadi and g.gun between gizli.bugun() - 7 and gizli.bugun() - 1
    and (i.gorev_id is null or (i.durum = 'yapildi' and i.yanlis is null and g.tur = 'test' and g.soru_sayisi is not null))
$$;

-- Koç her öğrencinin velisine en geç 28 günde bir açıklama yazar; son hafta iş düşer.
create function gizli.aciklama_bekleyen() returns table (ogrenci_id uuid, en_gec date)
language sql stable security definer set search_path = ''
as $$
  select o.id, x.son + 28 from public.ogrenci o join public.hesap h on h.id = o.id and h.durum <> 'pasif'
  cross join lateral (select coalesce(
    (select max(a.yazildi_at at time zone 'Europe/Istanbul')::date from public.koc_aciklamasi a where a.ogrenci_id = o.id),
    (select min(p.hafta_basi) from public.haftalik_program p where p.ogrenci_id = o.id and p.gonderildi_at is not null)) as son) x
  where o.id in (select gizli.ogrencilerim()) and x.son + 21 <= gizli.bugun()
    and exists (select 1 from public.veli_ogrenci vo where vo.ogrenci_id = o.id and vo.koptu_at is null and (o.veli_onayi_gerekli or vo.ogrenci_izni_at is not null))
$$;

create function public.toplu_islerim() returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
begin
  perform gizli.yetki(gizli.rolum() = 'koc');
  return jsonb_build_object(
    'eksikler', (select coalesce(jsonb_agg(to_jsonb(g) - 'ogrenci' || jsonb_build_object('ogrenci_id', g.ogrenci_id) order by g.gun, g.sira), '[]') from (
      select e.id, e.ogrenci_id, e.eksik, y.gun, y.sira, y.tur, d.ad as ders, coalesce(k.ad, y.ek ->> 'konu', y.baslik) as konu, y.soru_sayisi as soru
      from gizli.eksik_gorevler() e join public.gorev y on y.id = e.id left join public.ders d on d.id = y.ders_id left join public.konu k on k.id = y.konu_id) g),
    'sorulan', (select coalesce(jsonb_object_agg(s.ogrenci_id, s.an), '{}') from gizli.toplu_soru s where s.koc_id = auth.uid()),
    'aciklamalar', (select coalesce(jsonb_agg(jsonb_build_object('ogrenci_id', b.ogrenci_id, 'en_gec', b.en_gec,
        'bekleyen_deneme', exists (select 1 from public.deneme d where d.ogrenci_id = b.ogrenci_id and d.silindi_at is null and d.veliye_acik_at > now())) order by b.en_gec, b.ogrenci_id), '[]') from gizli.aciklama_bekleyen() b),
    'kitaplar', (select coalesce(jsonb_agg(jsonb_build_object('ogrenci_id', x.ogrenci_id, 'sayi', x.sayi)), '[]') from (
      select ok.ogrenci_id, count(*) as sayi from public.ogrenci_kitap ok where ok.durum = 'bekliyor' and ok.ogrenci_id in (select gizli.ogrencilerim()) group by ok.ogrenci_id) x),
    'ogrenciler', (select coalesce(jsonb_agg(jsonb_build_object('id', o.id, 'ad', h.ad, 'sinif', o.sinif, 'sube', o.sube) order by h.ad, o.id), '[]')
      from public.ogrenci o join public.hesap h on h.id = o.id where o.id in (select gizli.ogrencilerim())));
end $$;

-- sor: {mesajlar: [{id, ogrenci, yazi}]}. isaret: {id, durum, yanlis, bos}. geriAl: {id, eksik} koçun yazdığını siler.
create function public.toplu_yap(p_is jsonb) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_tur text := p_is ->> 'tur';
  v_id uuid := (p_is ->> 'id')::uuid;
  v_ogrenci uuid;
  v_yazisma uuid;
  m record;
begin
  perform gizli.yetki(gizli.rolum() = 'koc');
  if v_tur = 'sor' then
    if jsonb_array_length(p_is -> 'mesajlar') not between 1 and 100 then raise exception 'Öğrenci seçilmedi'; end if;
    for m in select * from jsonb_to_recordset(p_is -> 'mesajlar') as x (id uuid, ogrenci uuid, yazi text) order by ogrenci loop
      perform gizli.yetki(m.ogrenci in (select gizli.ogrencilerim()));
      insert into public.yazisma (ogrenci_id, koc_id) values (m.ogrenci, auth.uid()) on conflict (ogrenci_id, koc_id, veli_id) do nothing;
      select id into v_yazisma from public.yazisma where ogrenci_id = m.ogrenci and koc_id = auth.uid() and veli_id is null;
      perform public.mesaj_yap(jsonb_build_object('tur', 'gonder', 'id', m.id, 'yazisma', v_yazisma, 'yazi', m.yazi));
      insert into gizli.toplu_soru (koc_id, ogrenci_id) values (auth.uid(), m.ogrenci) on conflict (koc_id, ogrenci_id) do update set an = now();
    end loop;
    return;
  end if;
  select ogrenci_id into v_ogrenci from public.gorev where id = v_id for update;
  perform gizli.yetki(v_ogrenci in (select gizli.ogrencilerim()));
  if v_tur = 'isaret' then
    -- Bu sırada öğrenci kendisi yazdıysa onunki kalır.
    if not exists (select 1 from gizli.eksik_gorevler() e where e.id = v_id) then raise exception 'Öğrenci bunu az önce kendisi yazdı'; end if;
    if coalesce(p_is ->> 'durum', '') not in ('yapildi', 'yapilmadi') then raise exception 'Karar anlaşılmadı'; end if;
    insert into public.gorev_isareti as i (gorev_id, ogrenci_id, durum, yanlis, bos)
    values (v_id, v_ogrenci, p_is ->> 'durum', (p_is ->> 'yanlis')::int, (p_is ->> 'bos')::int)
    on conflict (gorev_id) do update set yanlis = excluded.yanlis, bos = excluded.bos;
  elsif v_tur = 'geriAl' then
    if p_is ->> 'eksik' = 'isaret' then
      delete from public.gorev_isareti where gorev_id = v_id and isaretleyen_id = auth.uid();
    else
      update public.gorev_isareti set yanlis = null, bos = null where gorev_id = v_id;
    end if;
  else
    raise exception 'Bilinmeyen iş';
  end if;
end $$;

revoke all on gizli.toplu_soru from public, anon, authenticated;
grant all on gizli.toplu_soru to service_role;
revoke execute on function gizli.eksik_gorevler(), gizli.aciklama_bekleyen(), public.toplu_islerim(), public.toplu_yap(jsonb) from public, anon, authenticated;
grant execute on function public.toplu_islerim(), public.toplu_yap(jsonb) to authenticated, service_role;
grant execute on function gizli.eksik_gorevler(), gizli.aciklama_bekleyen() to service_role;

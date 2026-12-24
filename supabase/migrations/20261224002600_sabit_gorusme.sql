-- Her hafta ya da iki haftada bir aynı saatte olan görüşme. Randevular iki hafta öncesinden yazılır, günlük iş sürdürür.

create table gizli.sabit_gorusme (
  ogrenci_id uuid primary key references public.ogrenci (id) on delete cascade,
  koc_id uuid not null references public.hesap (id) on delete cascade,
  -- 0 pazartesi. dk: günün kaçıncı dakikası.
  gun int not null check (gun between 0 and 6),
  dk int not null check (dk between 0 and 1439),
  -- Kaç haftada bir.
  siklik int not null check (siklik in (1, 2)),
  ilk date not null,
  -- Bu güne kadar olanlar yazıldı. İptal edilen yeniden yazılmaz.
  yazildi date not null
);
alter table gizli.sabit_gorusme enable row level security;

-- Dolu saatin üstüne yazılmaz, o hafta atlanır. Tatile denk gelen yazılır: koçun ekranı başka saat önerir.
create function gizli.sabit_uret(p_koc uuid default null) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  g gizli.sabit_gorusme;
  v_gun date;
  v_bas timestamptz;
  v_ara interval := make_interval(mins => gizli.randevu_ayari('sure') + gizli.randevu_ayari('ara'));
  v_son date := gizli.bugun() + 14;
begin
  -- Koçu değişen öğrencinin yeni saatini yeni koçu seçer.
  delete from gizli.sabit_gorusme x using public.ogrenci o where o.id = x.ogrenci_id and o.koc_id is distinct from x.koc_id;
  for g in select x.* from gizli.sabit_gorusme x join public.hesap h on h.id = x.ogrenci_id and h.durum <> 'pasif'
    where x.koc_id = coalesce(p_koc, x.koc_id) and x.yazildi < v_son order by x.koc_id, x.ogrenci_id for update of x
  loop
    perform pg_advisory_xact_lock(hashtextextended('randevu' || g.koc_id, 0));
    for v_gun in select d::date from generate_series(g.ilk, v_son, make_interval(days => 7 * g.siklik)) d where d::date > g.yazildi loop
      v_bas := (v_gun + make_interval(mins => g.dk)) at time zone 'Europe/Istanbul';
      continue when v_bas <= now() or gizli.izinli(g.koc_id, v_gun) or exists (
        select 1 from public.randevu r where r.koc_id = g.koc_id and r.durum in ('planli', 'davet') and r.baslangic > v_bas - v_ara and r.baslangic < v_bas + v_ara);
      delete from public.uygun_saat u where u.koc_id = g.koc_id and not u.dolu and u.baslangic > v_bas - v_ara and u.baslangic < v_bas + v_ara;
      insert into public.randevu (ogrenci_id, koc_id, baslangic, bitis, yuz_yuze, tur)
      select g.ogrenci_id, g.koc_id, v_bas, v_bas + make_interval(mins => gizli.randevu_ayari('sure')), o.sube is not null, 'sabit' from public.ogrenci o where o.id = g.ogrenci_id;
    end loop;
    update gizli.sabit_gorusme set yazildi = v_son where ogrenci_id = g.ogrenci_id;
  end loop;
end $$;

-- Koçun öğrencileri ve varsa sabit saatleri.
create function public.sabit_gorusmelerim() returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
begin
  perform gizli.yetki(gizli.rolum() = 'koc');
  return (select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object('id', h.id, 'ad', h.ad, 'sinif', o.sinif, 'sube', o.sube,
      'gun', g.gun, 'saat', to_char(make_interval(mins => g.dk), 'HH24.MI'), 'siklik', g.siklik)) order by g.gun, g.dk, h.ad, h.id), '[]')
    from public.ogrenci o join public.hesap h on h.id = o.id and h.durum <> 'pasif'
    left join gizli.sabit_gorusme g on g.ogrenci_id = o.id and g.koc_id = auth.uid()
    where o.id in (select gizli.ogrencilerim()) and o.koc_onayi_at is not null);
end $$;

-- p_saat boşsa sabit görüşme kalkar. false: o gün ve saatte başka öğrenciyle sabit görüşme var, hiçbir şey değişmedi.
create function public.sabit_gorusme_yaz(p_ogrenci uuid, p_gun int default null, p_saat text default null, p_siklik int default 1) returns boolean
language plpgsql security definer set search_path = ''
as $$
declare
  v_dk int;
  v_ilk date;
begin
  perform gizli.yetki(gizli.rolum() = 'koc' and exists (
    select 1 from public.ogrenci where id = p_ogrenci and id in (select gizli.ogrencilerim()) and koc_onayi_at is not null));
  perform pg_advisory_xact_lock(hashtextextended('randevu' || auth.uid(), 0));
  if p_saat is not null then
    if p_saat !~ '^([01][0-9]|2[0-3])[.][0-5][0-9]$' or p_gun is null or p_gun not between 0 and 6 or coalesce(p_siklik, 0) not in (1, 2) then
      raise exception 'Gün ya da saat anlaşılmadı';
    end if;
    v_dk := split_part(p_saat, '.', 1)::int * 60 + split_part(p_saat, '.', 2)::int;
    if v_dk + gizli.randevu_ayari('sure') > gizli.randevu_ayari('en_gec') then raise exception 'Bu saat çok geç'; end if;
    if exists (select 1 from gizli.sabit_gorusme g join public.hesap h on h.id = g.ogrenci_id and h.durum <> 'pasif'
      where g.koc_id = auth.uid() and g.ogrenci_id <> p_ogrenci and g.gun = p_gun and abs(g.dk - v_dk) < gizli.randevu_ayari('sure') + gizli.randevu_ayari('ara')) then
      return false;
    end if;
  end if;
  -- Aynısı yeniden gelirse iptal edilmiş haftalar geri açılmaz.
  if exists (select 1 from gizli.sabit_gorusme where ogrenci_id = p_ogrenci and koc_id = auth.uid() and gun = p_gun and dk = v_dk and siklik = p_siklik) then
    return true;
  end if;
  delete from public.randevu where ogrenci_id = p_ogrenci and koc_id = auth.uid() and tur = 'sabit' and durum in ('planli', 'davet') and baslangic > now()
    and not exists (select 1 from public.gorusme_notu n where n.randevu_id = randevu.id);
  delete from gizli.sabit_gorusme where ogrenci_id = p_ogrenci;
  if p_saat is null then return true; end if;
  v_ilk := date_trunc('week', gizli.bugun())::date + p_gun;
  if (v_ilk + make_interval(mins => v_dk)) at time zone 'Europe/Istanbul' <= now() then v_ilk := v_ilk + 7; end if;
  insert into gizli.sabit_gorusme (ogrenci_id, koc_id, gun, dk, siklik, ilk, yazildi) values (p_ogrenci, auth.uid(), p_gun, v_dk, p_siklik, v_ilk, v_ilk - 1);
  perform gizli.sabit_uret(auth.uid());
  return true;
end $$;

revoke all on gizli.sabit_gorusme from public, anon, authenticated;
grant all on gizli.sabit_gorusme to service_role;
revoke execute on function gizli.sabit_uret(uuid), public.sabit_gorusmelerim(), public.sabit_gorusme_yaz(uuid, int, text, int) from public, anon, authenticated;
grant execute on function public.sabit_gorusmelerim(), public.sabit_gorusme_yaz(uuid, int, text, int) to authenticated, service_role;
grant execute on function gizli.sabit_uret(uuid) to service_role;

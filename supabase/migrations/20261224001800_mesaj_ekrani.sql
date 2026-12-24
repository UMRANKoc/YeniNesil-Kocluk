-- Mesajlar ekranı: kutuyu tek seferde okuma ve ekrandaki her işin sunucudaki karşılığı.

alter table public.mesaj
  add column okundu_at timestamptz,
  -- Koç "Yanıt gerekmiyor" dedi.
  add column kapandi_at timestamptz,
  -- "Bugün görüşeceğim" yazısı ya da öğrencinin ona yanıtı.
  add column gorusme boolean not null default false,
  -- "Seni aradım, ulaşamadım."
  add column aradi boolean not null default false;

-- Okundu ve "yanıt gerekmiyor" artık mesaj başına tutulur.
drop table public.mesaj_okundu;
drop policy koc on public.yazisma;
revoke update (yanit_gerekmiyor_at) on public.yazisma from authenticated;
alter table public.yazisma drop column yanit_gerekmiyor_at;

create function gizli.gorusme_yazisi() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  -- Görüşme teklifine verilen yanıt ders sorusu değildir, söz istemez.
  if new.gorusme then new.yanit_son_at := null; end if;
  return new;
end $$;
-- Adı alfabede sonra geldiği için mesaj_kurali'ndan sonra çalışır.
create trigger mesaj_sozu before insert on public.mesaj
  for each row execute function gizli.gorusme_yazisi();

drop function public.duyuru_gonder(text, text, text);
create function public.duyuru_gonder(p_kime text, p_kapsam text, p_govde text, p_id uuid default gen_random_uuid()) returns int
language plpgsql security definer set search_path = ''
as $$
begin
  perform gizli.yetki(gizli.rolum() = 'koc');
  -- Yanıtı gelmeyen istek yeniden gelirse ikinci kez gitmez.
  if not exists (select 1 from public.duyuru where id = p_id and koc_id = auth.uid()) then
    insert into public.duyuru (id, kime, kapsam, govde) values (p_id, p_kime, p_kapsam, p_govde);
    insert into public.duyuru_alici (duyuru_id, hesap_id, ogrenci_id)
    select p_id, k.hesap_id, k.ogrenci_id from gizli.duyuru_kisileri(p_kime, p_kapsam) k;
    if not found then raise exception 'Bu duyuruyu alacak kimse yok'; end if;
  end if;
  return public.duyuru_sayisi(p_kime, p_kapsam);
end $$;

-- Kişinin yazabildiği kutular, son mesajlarıyla. Kutusu olmayan öğrenci ve veli için açılır.
create function public.mesajlarim() returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_koc boolean := gizli.rolum() = 'koc';
begin
  insert into public.yazisma (ogrenci_id, koc_id, veli_id)
  select o.id, o.koc_id, k.veli_id from public.ogrenci o
  cross join lateral (
    select null::uuid as veli_id where v_koc or o.id = gizli.ben_ogrenci()
    union all
    select vo.veli_id from public.veli_ogrenci vo
    where vo.ogrenci_id = o.id and vo.koptu_at is null and (v_koc or vo.veli_id = auth.uid())
  ) k
  where o.id in (select gizli.ogrencilerim() union select gizli.ben_ogrenci() union select gizli.tam_cocuklarim())
    and o.koc_onayi_at is not null
  on conflict (ogrenci_id, koc_id, veli_id) do nothing;

  return jsonb_build_object(
    'koc', (select string_agg(distinct concat_ws(' ', h.ad, nullif(h.soyad, '')), ', ') from public.hesap h
      join public.yazisma y on y.koc_id = h.id where y.id in (select gizli.yazabildigim())),
    'duyuru', (select d.govde from public.duyuru d where not v_koc and d.id in (select gizli.duyurularim()) order by d.gonderildi_at desc limit 1),
    'alicilar', case when v_koc then (
      select jsonb_object_agg(k, (select jsonb_object_agg(g, public.duyuru_sayisi(k, g)) from unnest(array['hepsi', 'dershaneli', 'dershanesiz']) g))
      from unnest(array['veli', 'ogrenci']) k) end,
    'yazismalar', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', y.id, 'ogrenci_id', o.id, 'ad', h.ad, 'sinif', o.sinif, 'sube', o.sube,
        'veli', case when y.veli_id is not null then concat_ws(' ', v.ad, nullif(v.soyad, '')) end,
        'telefon', case when v_koc then (select i.telefon from public.iletisim i where i.hesap_id = coalesce(y.veli_id, o.id)) end,
        'mesajlar', coalesce(m.liste, '[]'), 'konus', k.konus, 'gorus', k.gorus, 'ulasilamadi', k.ulasilamadi,
        'gorus_yanit', k.gorus is not null and m.gorus_yanit_at >= k.gorus
      ) order by h.ad, o.id, y.veli_id nulls first), '[]')
      from public.yazisma y
      join public.ogrenci o on o.id = y.ogrenci_id
      join public.hesap h on h.id = o.id
      left join public.hesap v on v.id = y.veli_id
      left join lateral (
        select jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
            'id', x.id, 'koc', x.gonderen_id = y.koc_id, 'an', x.gonderildi_at, 'yazi', case when x.geri_cekildi_at is null then x.govde else '' end,
            'okundu', x.okundu_at, 'geri', nullif(x.geri_cekildi_at is not null, false), 'sorum', x.yanitlanmayan_id,
            'ekler', case when x.geri_cekildi_at is null then
              (select jsonb_agg(jsonb_strip_nulls(jsonb_build_object('id', e.id, 'ad', e.ad, 'boyut', e.boyut, 'foto', nullif(e.tur = 'jpg', false))) order by e.sira)
              from public.mesaj_eki e where e.mesaj_id = x.id) end,
            'soruldu', nullif(exists (select 1 from public.mesaj s where s.yanitlanmayan_id = x.id), false),
            'kapandi', nullif(x.kapandi_at is not null, false), 'gorusme', nullif(x.gorusme, false), 'aradi', nullif(x.aradi, false),
            'ilk', case when x.duzenlendi_at is not null and x.geri_cekildi_at is null then
              (select g.govde from gizli.mesaj_gecmisi g where g.mesaj_id = x.id order by g.degisti_at limit 1) end
          )) order by x.gonderildi_at, x.id) as liste,
          max(x.gonderildi_at) filter (where x.gorusme and x.gonderen_id <> y.koc_id) as gorus_yanit_at
        from (select * from public.mesaj where yazisma_id = y.id order by gonderildi_at desc limit 100) x
      ) m on true
      left join lateral (
        -- Konuşma isteği öğrenciyle koç arasındadır, veli görmez.
        select min(i.istendi_at) filter (where not i.koctan) as konus, min(i.istendi_at) filter (where i.koctan) as gorus, max(i.son_arama_at) as ulasilamadi
        from public.konusma_istegi i where i.ogrenci_id = y.ogrenci_id and i.kapandi_at is null and y.veli_id is null
      ) k on true
      where y.id in (select gizli.yazabildigim())
    ));
end $$;

-- Ekrandaki işin aynısı (src/servis/tipler.ts, MesajIsi). Aynı kimlikle iki kez gelirse sonuç değişmez.
create function public.mesaj_yap(p_is jsonb) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_is text := p_is ->> 'tur';
  v_koc boolean := gizli.rolum() = 'koc';
  v_id uuid;
  v_ekler uuid[];
  v_sayi int;
  y public.yazisma;
  m public.mesaj;
begin
  if v_is = 'duyuru' then
    perform public.duyuru_gonder(p_is ->> 'kime', p_is ->> 'grup', p_is ->> 'yazi', (p_is ->> 'id')::uuid);
    return;
  end if;
  select * into y from public.yazisma where id = (p_is ->> 'yazisma')::uuid and id in (select gizli.yazabildigim());
  perform gizli.yetki(found);
  v_id := (p_is ->> 'id')::uuid;

  if v_is in ('gonder', 'ulasilamadi') then
    select * into m from public.mesaj where id = v_id;
    if found then
      perform gizli.yetki(m.gonderen_id = auth.uid());
      return;
    end if;
  end if;

  if v_is = 'gonder' then
    v_ekler := array(select (x ->> 'id')::uuid from jsonb_array_elements(coalesce(p_is -> 'ekler', '[]')) x);
    if cardinality(v_ekler) > 3 then raise exception 'En çok 3 dosya eklenebilir'; end if;
    if (btrim(coalesce(p_is ->> 'yazi', '')) = '' and cardinality(v_ekler) = 0) or length(p_is ->> 'yazi') > 4000 then raise exception 'Mesaj 1 ile 4000 harf arasında olmalı'; end if;
    if exists (select 1 from public.mesaj where yanitlanmayan_id = (p_is ->> 'sorum')::uuid) then raise exception 'Bu soruyu daha önce bildirdin'; end if;
    insert into public.mesaj (id, yazisma_id, gonderen_id, govde, yanitlanmayan_id, gorusme, yanit_sayilmaz, sablon)
    values (v_id, y.id, auth.uid(), coalesce(p_is ->> 'yazi', ''), (p_is ->> 'sorum')::uuid, coalesce((p_is ->> 'gorusme')::boolean, false),
      v_koc and coalesce((p_is ->> 'gorusme')::boolean, false), p_is ->> 'sablon');
    -- Yalnız kendi yüklediği ve daha hiçbir mesaja konmamış dosya.
    insert into public.mesaj_eki (id, mesaj_id, sira, ad, tur, boyut)
    select e.id, v_id, array_position(v_ekler, e.id), e.ad, e.tur, e.boyut from gizli.bekleyen_ek e where e.id = any (v_ekler) and e.hesap_id = auth.uid();
    get diagnostics v_sayi = row_count;
    if v_sayi <> cardinality(v_ekler) then raise exception 'Dosyanın süresi doldu, yeniden ekle'; end if;
    delete from gizli.bekleyen_ek where id = any (v_ekler);
    if v_koc and (p_is ->> 'gorusme')::boolean and y.veli_id is null then
      insert into public.konusma_istegi (ogrenci_id, koctan) values (y.ogrenci_id, true)
      on conflict (ogrenci_id, koctan) where kapandi_at is null do nothing;
    end if;
  elsif v_is = 'ulasilamadi' then
    perform gizli.yetki(v_koc);
    insert into public.mesaj (id, yazisma_id, gonderen_id, govde, aradi, yanit_sayilmaz)
    values (v_id, y.id, auth.uid(), 'Seni aradım, ulaşamadım. Yeniden arayacağım.', true, true);
    update public.konusma_istegi set son_arama_at = now() where ogrenci_id = y.ogrenci_id and kapandi_at is null;
  elsif v_is = 'duzelt' then
    if btrim(coalesce(p_is ->> 'yazi', '')) = '' or length(p_is ->> 'yazi') > 4000 then raise exception 'Mesaj 1 ile 4000 harf arasında olmalı'; end if;
    update public.mesaj set govde = p_is ->> 'yazi' where id = v_id and yazisma_id = y.id and gonderen_id = auth.uid() and not gorusme and not aradi;
    perform gizli.yetki(found);
  elsif v_is = 'geriCek' then
    perform public.mesaj_geri_cek(v_id);
    if exists (select 1 from public.mesaj where id = v_id and gorusme) then
      update public.konusma_istegi set kapandi_at = now() where ogrenci_id = y.ogrenci_id and koctan and kapandi_at is null;
    end if;
  elsif v_is = 'oku' then
    update public.mesaj set okundu_at = now() where yazisma_id = y.id and okundu_at is null and (gonderen_id = y.koc_id) <> v_koc;
  elsif v_is = 'konus' then
    perform gizli.yetki(y.ogrenci_id = gizli.ben_ogrenci());
    insert into public.konusma_istegi (ogrenci_id) values (y.ogrenci_id)
    on conflict (ogrenci_id, koctan) where kapandi_at is null do nothing;
  elsif v_is = 'gorustu' then
    perform gizli.yetki(v_koc);
    update public.konusma_istegi set kapandi_at = now() where ogrenci_id = y.ogrenci_id and kapandi_at is null;
  elsif v_is = 'gerekmez' then
    perform gizli.yetki(v_koc);
    update public.mesaj set kapandi_at = now() where yazisma_id = y.id and gonderen_id <> auth.uid() and kapandi_at is null
      and id in (select x::uuid from jsonb_array_elements_text(p_is -> 'idler') x);
  else
    raise exception 'Tanınmayan iş';
  end if;
end $$;

revoke execute on function public.mesajlarim(), public.mesaj_yap(jsonb), public.duyuru_gonder(text, text, text, uuid) from public, anon;
grant execute on function public.mesajlarim(), public.mesaj_yap(jsonb), public.duyuru_gonder(text, text, text, uuid) to authenticated, service_role;

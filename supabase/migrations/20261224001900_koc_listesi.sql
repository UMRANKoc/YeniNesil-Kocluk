-- "Bugün kime bakmalıyım": listenin kaynakları tek okumada, koçun kararları tek işlemde.
--
-- Satırları site kurar, burası yalnız neyin beklediğini söyler. Karar uygulanınca sebep ortadan kalkar;
-- satırın o günkü hâli takip tablosunda durur, "Bugün kapananlar"dan geri alınabilsin diye.

insert into public.ayar (anahtar, deger) values
  -- Pilotta denenecek sayılar. Günler: işaretsiz geçen, konuşulmayan. soru: yanıtı kaç iş günü beklenir.
  ('koc_listesi', '{"en_cok_ogrenci": 5, "sessiz_gun": 3, "uzun_gun": 14, "uzun_gunde": 2, "soru_is_gunu": 2, "deneme": 3, "yarim_gun": 10}');

drop table public.takip;
create table public.takip (
  koc_id uuid not null references public.hesap (id) on delete cascade,
  ogrenci_id uuid not null references public.ogrenci (id) on delete cascade,
  gun date not null default gizli.bugun(),
  -- Sitenin satıra verdiği ad: "is-<görev>", "sessiz-<öğrenci>-<gün>"
  satir text not null check (length(satir) between 3 and 200),
  -- Satırın ekrandaki hâli. Telefon ve mesajın kendisi burada durmaz.
  veri jsonb not null check (jsonb_typeof(veri) = 'object' and pg_column_size(veri) < 8000),
  isaret jsonb not null check (jsonb_typeof(isaret) = 'object' and pg_column_size(isaret) < 2000),
  -- Geri alırken neyin değiştiği.
  etki jsonb not null default '{}',
  an timestamptz not null default now(),
  primary key (koc_id, satir, gun)
);
create index on public.takip (ogrenci_id);
alter table public.takip enable row level security;
grant select on public.takip to authenticated;
create policy oku on public.takip for select to authenticated
  using (koc_id = auth.uid() and ogrenci_id in (select gizli.ogrencilerim()));

-- Koç görevi kapatınca, testi açınca ya da eksik sonucu yazınca işaret öğrencinin kendi işareti olarak kalır.
create or replace function gizli.isaret_kurali() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_soru int;
  v_koc text[] := case when auth.uid() = new.ogrenci_id then '{kontrol_at}' else '{kontrol_at,takildi,yanlis,bos,dogru}' end;
begin
  -- Kural, satır yetkisinden önce çalışır; yetkisize görev hakkında bilgi vermesin.
  if auth.uid() is not null then
    if new.ogrenci_id is distinct from gizli.ben_ogrenci() and new.ogrenci_id not in (select gizli.yonettigim()) then
      raise exception 'Bu işlem için yetkin yok' using errcode = '42501';
    end if;
    if tg_op = 'INSERT' or (to_jsonb(new) - v_koc) is distinct from (to_jsonb(old) - v_koc) then
      new.isaretleyen_id := auth.uid();
      new.isaretlendi_at := now();
    end if;
  end if;
  select soru_sayisi into v_soru from public.gorev where id = new.gorev_id and ogrenci_id = new.ogrenci_id;
  if coalesce(new.yapilan_soru, 0) > v_soru or coalesce(new.yanlis, 0) + coalesce(new.bos, 0) > v_soru then
    raise exception 'Bu test % soru', v_soru;
  end if;
  new.dogru := case when new.durum = 'yapildi' and new.yanlis is not null and new.bos is not null
    then v_soru - new.yanlis - new.bos end;
  return new;
end $$;

-- ---------------------------------------------------------------- okuma

-- Gönderilmiş programda, sınırı dolmamış günler: [{"gun", "yer"}]
create function gizli.bos_yerler(p_ogrenci uuid) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object('gun', x.gun, 'yer', x.yer) order by x.gun), '[]') from (
    select h.gun, h.sinir - (select count(*) from public.gorev g
      where g.program_id = p.id and g.gun = h.gun and g.silindi_at is null and not g.sigmadi) as yer
    from public.haftalik_program p cross join lateral public.haftanin_gunleri(p_ogrenci, p.hafta_basi) h
    where p.ogrenci_id = p_ogrenci and p.gonderildi_at is not null and h.gun between gizli.bugun() + 1 and gizli.bugun() + 7
  ) x where x.yer > 0
$$;

create function public.koc_listem() returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_bugun date := gizli.bugun();
  v_hafta date := date_trunc('week', v_bugun)::date;
  a jsonb;
begin
  perform gizli.yetki(gizli.rolum() = 'koc');
  select deger into a from public.ayar where anahtar = 'koc_listesi';
  return jsonb_build_object(
    'ayar', a,
    'ogrenciler', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', o.id, 'ad', h.ad, 'soyad', h.soyad, 'sinif', o.sinif, 'sube', o.sube, 'onayli', o.koc_onayi_at is not null, 'acik', h.durum = 'acik',
        'acildi_at', (select max(i.an) from public.islem_kaydi i where i.kayit_id = o.id::text and i.tablo = 'davet' and i.islem = 'sifre_belirlendi'),
        'telefon', (select i.telefon from public.iletisim i where i.hesap_id = o.id),
        'programli', p.var,
        'ilk_yanit_at', case when not p.var then (select max(y.yanit_at) from public.hafta_yaniti y where y.ogrenci_id = o.id) end,
        'ders_gunleri', (select coalesce(jsonb_agg(distinct d.gun - 1), '[]') from public.dershane_dersi d where d.ogrenci_id = o.id),
        -- Geçen, bu ve gelecek hafta
        'haftalar', case when p.var then (select jsonb_agg((select jsonb_agg(g.secim order by g.gun) from gizli.hafta_gunleri(o.id, v_hafta + 7 * n) g) order by n) from generate_series(-1, 1) n) end,
        'gelecek_yanitli', exists (select 1 from public.hafta_yaniti y where y.ogrenci_id = o.id and y.hafta_basi = v_hafta + 7),
        'takvimden', coalesce((select t.isaret ->> 'secim' = 'Takvimden devam et' from public.takip t
          where t.koc_id = auth.uid() and t.ogrenci_id = o.id and t.satir like 'gun-%-dershane-%' and t.isaret ->> 'is' = 'secim' order by t.an desc limit 1), false),
        'son_isaret', s.son_isaret,
        -- Son işaretten sonra günü geçmiş, işaretsiz ilk görev
        'isaretsiz', (select min(g.gun) from public.gorev g join public.haftalik_program hp on hp.id = g.program_id and hp.gonderildi_at is not null
          where g.ogrenci_id = o.id and g.silindi_at is null and not g.sigmadi and g.gun < v_bugun and g.gun > coalesce(s.son_isaret, '-infinity')
            and not exists (select 1 from public.gorev_isareti i where i.gorev_id = g.id)),
        'bos_yerler', case when p.var then gizli.bos_yerler(o.id) else '[]' end,
        'gorusme', r.son,
        'randevu_var', exists (select 1 from public.randevu y where y.ogrenci_id = o.id and y.durum in ('planli', 'davet') and y.tur <> 'veli' and y.bitis > now()),
        'son_temas', greatest(r.son, o.koc_onayi_at,
          (select max(m.gonderildi_at) from public.mesaj m join public.yazisma y on y.id = m.yazisma_id where y.ogrenci_id = o.id and y.koc_id = auth.uid() and y.veli_id is null),
          (select max(k.kapandi_at) from public.konusma_istegi k where k.ogrenci_id = o.id),
          (select max(t.an) from public.takip t where t.koc_id = auth.uid() and t.ogrenci_id = o.id and t.isaret ->> 'is' in ('gorustu', 'konusuldu'))),
        'deneme', d.sayi, 'son_deneme', d.son
      ) order by h.ad, o.id), '[]')
      from public.ogrenci o join public.hesap h on h.id = o.id
      cross join lateral (select exists (select 1 from public.haftalik_program x where x.ogrenci_id = o.id and x.gonderildi_at is not null) as var) p
      cross join lateral (select (max(i.isaretlendi_at) at time zone 'Europe/Istanbul')::date as son_isaret from public.gorev_isareti i where i.ogrenci_id = o.id and i.isaretleyen_id is distinct from auth.uid()) s
      cross join lateral (select max(y.baslangic) as son from public.randevu y left join public.gorusme_notu n on n.randevu_id = y.id
        where y.ogrenci_id = o.id and y.tur <> 'veli' and (y.durum = 'yapildi' or n.randevu_id is not null)) r
      -- Son görüşmeden sonra girilen denemeler
      cross join lateral (select count(*) as sayi, max(y.tarih) as son from public.deneme y
        where y.ogrenci_id = o.id and y.silindi_at is null and y.itiraz_at is null and y.tarih > coalesce((r.son at time zone 'Europe/Istanbul')::date, v_bugun - 90)) d
      where o.id in (select gizli.ogrencilerim())),
    -- Karar bekleyen görevler: yarım kalan, iki kez devredilen, yapılmayan
    'isler', (
      select coalesce(jsonb_agg(jsonb_build_object('id', g.id, 'ogrenci_id', g.ogrenci_id, 'gun', g.gun, 'tur', g.tur, 'ders', d.ad,
        'konu', coalesce(k.ad, g.ek ->> 'konu', g.baslik), 'soru', g.soru_sayisi, 'yapilan', i.yapilan_soru, 'durum', i.durum, 'neden', i.neden, 'devir', g.devir_sayisi) order by g.gun, g.sira), '[]')
      from public.gorev g
      join public.haftalik_program p on p.id = g.program_id and p.gonderildi_at is not null
      left join public.gorev_isareti i on i.gorev_id = g.id
      left join public.ders d on d.id = g.ders_id
      left join public.konu k on k.id = g.konu_id
      where g.ogrenci_id in (select gizli.ogrencilerim()) and g.silindi_at is null and not g.sigmadi and g.ders_id is not null
        and g.gun between v_bugun - (a ->> 'yarim_gun')::int and v_bugun - 1 and i.kontrol_at is null
        and (i.durum in ('yarim', 'yapilmadi') or (i.gorev_id is null and g.devir_sayisi = 2))
        and not exists (select 1 from public.gorev y where y.onceki_id = g.id and y.silindi_at is null)),
    -- Ders başına, son yapılan işaretten bu yana üst üste yapılmayan ödev sayısı için
    'yapilanlar', (
      select coalesce(jsonb_agg(jsonb_build_object('ogrenci_id', x.ogrenci_id, 'ders', x.ad, 'gun', x.gun)), '[]') from (
        select g.ogrenci_id, d.ad, max(g.gun) as gun from public.gorev g join public.gorev_isareti i on i.gorev_id = g.id and i.durum in ('yapildi', 'yarim')
        join public.ders d on d.id = g.ders_id
        where g.ogrenci_id in (select gizli.ogrencilerim()) and g.gun >= v_bugun - (a ->> 'yarim_gun')::int group by g.ogrenci_id, d.ad) x),
    'takilanlar', (
      select coalesce(jsonb_agg(jsonb_build_object('id', g.id, 'ogrenci_id', g.ogrenci_id, 'konu', coalesce(k.ad, g.ek ->> 'konu', g.baslik), 'an', i.isaretlendi_at,
        -- Yazdığı günden sonra işlenen video için test zaten açıktır.
        'test', exists (select 1 from public.gorev y where y.program_id = g.program_id and y.silindi_at is null and y.tur = 'test' and y.ek ->> 'once' = g.anahtar)) order by i.isaretlendi_at), '[]')
      from public.gorev g join public.gorev_isareti i on i.gorev_id = g.id and i.takildi and i.kontrol_at is null left join public.konu k on k.id = g.konu_id
      where g.ogrenci_id in (select gizli.ogrencilerim()) and g.silindi_at is null and g.gun >= v_bugun - 14),
    'itirazlar', (
      select coalesce(jsonb_agg(jsonb_build_object('id', d.id, 'ogrenci_id', d.ogrenci_id, 'tur', x.tur, 'ders', b.ad, 'an', x.acildi_at) order by x.acildi_at), '[]')
      from public.deneme_itirazi x join public.deneme d on d.id = x.deneme_id and d.silindi_at is null left join public.ders b on b.id = x.ders_id
      where x.kapandi_at is null and x.ogrenci_id in (select gizli.ogrencilerim())),
    'istekler', (
      select coalesce(jsonb_agg(jsonb_build_object('hesap_id', g.hesap_id, 'rol', h.rol, 'ad', h.ad, 'an', g.ilk_at,
        'ogrenci_id', case h.rol when 'ogrenci' then h.id else (select min(vo.ogrenci_id::text)::uuid from public.veli_ogrenci vo
          where vo.veli_id = h.id and vo.koptu_at is null and vo.ogrenci_id in (select gizli.ogrencilerim())) end,
        'gecmis', (select coalesce(jsonb_agg(z.an order by z.an), '[]') from (select i.an from public.islem_kaydi i
          where i.tablo = 'davet' and i.islem = 'yenileme' and i.kayit_id = h.id::text and i.an > now() - interval '7 days' order by i.an desc limit 3) z)) order by g.ilk_at), '[]')
      from public.giris_istekleri() g join public.hesap h on h.id = g.hesap_id),
    'kayitlar', (
      select coalesce(jsonb_agg(jsonb_build_object('satir', t.satir, 'gun', t.gun, 'veri', t.veri, 'isaret', t.isaret, 'an', t.an) order by t.an), '[]')
      from public.takip t where t.koc_id = auth.uid() and t.gun >= v_bugun - 30 and t.ogrenci_id in (select gizli.ogrencilerim())),
    'toplu', (
      select jsonb_build_object(
        'isaretsiz', count(*) filter (where i.gorev_id is null), 'isaretsiz_an', min(g.gun) filter (where i.gorev_id is null),
        'sonucsuz', count(*) filter (where i.durum = 'yapildi' and i.yanlis is null), 'sonucsuz_an', min(g.gun) filter (where i.durum = 'yapildi' and i.yanlis is null),
        'aciklama', (select count(*) from gizli.aciklama_bekleyen()),
        'kitap', (select count(*) from public.ogrenci_kitap ok where ok.durum = 'bekliyor' and ok.ogrenci_id in (select gizli.ogrencilerim())))
      from public.gorev g join public.haftalik_program p on p.id = g.program_id and p.gonderildi_at is not null
      left join public.gorev_isareti i on i.gorev_id = g.id
      where g.ogrenci_id in (select gizli.ogrencilerim()) and g.silindi_at is null and not g.sigmadi and g.gun between v_bugun - 7 and v_bugun - 1
        and (i.gorev_id is null or (g.tur = 'test' and g.soru_sayisi is not null)))
  );
end $$;

-- ---------------------------------------------------------------- görev kararı

-- p_kod: "koy <gün>…" sıradaki görevler bu günlere; "bol <gün> <gün>" iki parça; "sil" programdan çıkar; "birak" gelecek programa kalır.
-- Dönen: geri alırken silinecek ve yeniden açılacak kayıtlar.
create function gizli.is_karari(p_ogrenci uuid, p_gorevler uuid[], p_kod text) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_ne text := split_part(p_kod, ' ', 1);
  v_gunler date[] := (string_to_array(p_kod, ' '))[2:];
  g public.gorev;
  i public.gorev_isareti;
  v_kalan int; v_soru int; v_program uuid; v_yeni uuid; v_devam boolean;
  v_acilan jsonb := '[]'; v_kapanan jsonb := '[]'; v_eklenen jsonb := '[]';
  n int := 0;
  v_parca int;
begin
  if v_ne = 'birak' then return '{}'; end if;
  if v_ne not in ('koy', 'bol', 'sil') or cardinality(p_gorevler) not between 1 and 3
    or v_ne = 'koy' and cardinality(v_gunler) <> cardinality(p_gorevler) or v_ne = 'bol' and (cardinality(v_gunler) <> 2 or cardinality(p_gorevler) <> 1) then
    raise exception 'Karar anlaşılmadı';
  end if;
  for g in select y.* from unnest(p_gorevler) with ordinality u (id, sira) join public.gorev y on y.id = u.id order by u.sira for update of y loop
    n := n + 1;
    select * into i from public.gorev_isareti where gorev_id = g.id;
    if g.ogrenci_id <> p_ogrenci or g.gun >= gizli.bugun() or g.silindi_at is not null or i.durum = 'yapildi' or i.kontrol_at is not null
      or exists (select 1 from public.gorev y where y.onceki_id = g.id and y.silindi_at is null) then
      raise exception 'Bu görev için karar verilmiş';
    end if;
    v_devam := v_ne <> 'sil' and g.devir_sayisi < 2;
    if v_ne = 'koy' and not v_devam then raise exception 'Bu görev 2 kez devredildi; böl, değiştir veya sil'; end if;
    if not v_devam then
      -- Kapanan görevi öğrenci artık değiştiremez, haftanın sayılarında kalır.
      insert into public.gorev_isareti (gorev_id, ogrenci_id, durum, isaretleyen_id, kontrol_at) values (g.id, g.ogrenci_id, 'yapilmadi', auth.uid(), now())
      on conflict (gorev_id) do update set kontrol_at = now();
      if i.gorev_id is null then v_eklenen := v_eklenen || to_jsonb(g.id); else v_kapanan := v_kapanan || to_jsonb(g.id); end if;
    end if;
    continue when v_ne = 'sil';
    v_kalan := g.soru_sayisi - case when i.durum = 'yarim' then coalesce(i.yapilan_soru, 0) else 0 end;
    if v_kalan <= 0 then v_kalan := g.soru_sayisi; end if;
    if v_ne = 'bol' and coalesce(v_kalan, 0) < 2 then raise exception 'Bu görev bölünemez'; end if;
    for v_parca in 1..case v_ne when 'bol' then 2 else 1 end loop
      v_soru := case when v_ne = 'koy' then v_kalan when v_parca = 1 then (v_kalan + 1) / 2 else v_kalan / 2 end;
      select p.id into v_program from public.haftalik_program p
      where p.ogrenci_id = p_ogrenci and p.gonderildi_at is not null and v_gunler[n + v_parca - 1] between greatest(p.hafta_basi, gizli.bugun() + 1) and p.hafta_basi + 6 for update;
      if not found then raise exception 'Bu güne görev konmaz'; end if;
      insert into public.gorev (program_id, ogrenci_id, gun, sira, tur, ders_id, konu_id, baslik, kaynak, kitap_test_id, video_id, soru_sayisi, sure_dk, neden, onceki_id, devir_sayisi, anahtar, ek)
      values (v_program, p_ogrenci, v_gunler[n + v_parca - 1], (select coalesce(max(y.sira), 0) + 1 from public.gorev y where y.program_id = v_program), g.tur, g.ders_id, g.konu_id, g.baslik, g.kaynak,
        case when v_parca = 1 then g.kitap_test_id end, g.video_id, v_soru, greatest(5, case when g.soru_sayisi > 0 then ceil(g.sure_dk * v_soru::numeric / g.soru_sayisi) else g.sure_dk end),
        'Kalan iş',
        -- İlk parça eskisinin devamıdır. Program ekranı da aynı adı kullanır (program_yaz).
        case when v_devam and v_parca = 1 then g.id end, case when v_devam then g.devir_sayisi + 1 else 0 end,
        case when v_devam and v_parca = 1 then 'kalan-' else 'parca-' || v_parca || '-' end || g.id,
        g.ek - 'aralik' - 'once' - 'dersGunu' - 'no' || jsonb_strip_nulls(jsonb_build_object('soru', v_soru, 'kalan', true, 'elle', true, 'neden', 'Kalan iş')))
      returning id into v_yeni;
      v_acilan := v_acilan || to_jsonb(v_yeni);
    end loop;
  end loop;
  if n <> cardinality(p_gorevler) then raise exception 'Bu görev artık yok'; end if;
  for v_program in select distinct y.program_id from public.gorev y where y.id in (select x::uuid from jsonb_array_elements_text(v_acilan) x) loop
    if gizli.asan_gun(v_program, gizli.bugun() + 1) is not null then raise exception 'O gün doldu, başka gün seç'; end if;
  end loop;
  return jsonb_build_object('acilan', v_acilan, 'kapanan', v_kapanan, 'eklenen', v_eklenen);
end $$;

-- ---------------------------------------------------------------- yazma

-- p_satir, p_isaret: ekrandaki satırın adı ve karar (src/servis/tipler.ts, KocIsareti). Boş karar geri almadır.
-- p_veri: satırın ekrandaki hâli, yalnız aynı koça geri gösterilir.
create function public.koc_isareti_yaz(p_gun date, p_satir text, p_veri jsonb, p_isaret jsonb) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_tur text := split_part(p_satir, '-', 1);
  -- Satır adındaki ilk kayıt: görev, yazışma, öğrenci ya da hesap
  v_kayit uuid;
  v_is text := p_isaret ->> 'is';
  v_kod text := p_isaret ->> 'kod';
  v_ogrenci uuid := (p_veri ->> 'ogrenciId')::uuid;
  v_etki jsonb := '{}';
  v_id uuid := md5(concat_ws('|', auth.uid(), p_satir, p_gun, p_isaret::text))::uuid;
  v_yazisma uuid;
  t public.takip;
begin
  perform gizli.yetki(gizli.rolum() = 'koc');
  if p_gun is null or p_gun not between gizli.bugun() - 7 and gizli.bugun() then raise exception 'Bu günün listesi kapandı'; end if;
  if p_satir !~ '^[a-z]+-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}' then raise exception 'Satır anlaşılmadı'; end if;
  v_kayit := substr(p_satir, length(v_tur) + 2, 36)::uuid;
  perform pg_advisory_xact_lock(hashtextextended('takip' || auth.uid(), 0));
  select * into t from public.takip where koc_id = auth.uid() and satir = p_satir and gun = p_gun;
  v_ogrenci := coalesce(t.ogrenci_id, v_ogrenci);
  perform gizli.yetki(v_ogrenci in (select gizli.ogrencilerim()));

  if p_isaret is null then
    if t.satir is null then return; end if;
    -- Geri alma
    if t.etki ? 'konusma' then
      update public.konusma_istegi k set kapandi_at = null where k.ogrenci_id = v_ogrenci and k.id in (select x::uuid from jsonb_array_elements_text(t.etki -> 'konusma') x)
        and not exists (select 1 from public.konusma_istegi y where y.ogrenci_id = k.ogrenci_id and y.koctan = k.koctan and y.kapandi_at is null);
    end if;
    if t.etki ? 'onay' then update public.ogrenci set koc_onayi_at = null where id = v_ogrenci; end if;
    if t.etki ? 'takildi' then update public.gorev_isareti set takildi = true where gorev_id = v_kayit and ogrenci_id = v_ogrenci; end if;
    if t.etki ? 'randevu' and exists (select 1 from public.randevu where id = (t.etki ->> 'randevu')::uuid and durum in ('davet', 'planli')) then
      perform public.randevu_yap(jsonb_build_object('tur', 'iptal', 'id', t.etki ->> 'randevu'));
    end if;
    if t.etki ? 'acilan' then
      if exists (select 1 from public.gorev_isareti i where i.gorev_id in (select x::uuid from jsonb_array_elements_text(t.etki -> 'acilan') x)) then
        raise exception 'Öğrenci bu göreve başladı, geri alınamaz';
      end if;
      update public.gorev set silindi_at = now() where ogrenci_id = v_ogrenci and silindi_at is null and id in (select x::uuid from jsonb_array_elements_text(t.etki -> 'acilan') x);
      update public.gorev_isareti set kontrol_at = null where ogrenci_id = v_ogrenci and gorev_id in (select x::uuid from jsonb_array_elements_text(t.etki -> 'kapanan') x);
      delete from public.gorev_isareti where ogrenci_id = v_ogrenci and isaretleyen_id = auth.uid() and gorev_id in (select x::uuid from jsonb_array_elements_text(t.etki -> 'eklenen') x);
    end if;
    if t.etki ? 'baglanti' then
      -- Hazırlanan bağlantı kapanır, istek yeniden bekler.
      update sunucu.davet set kapandi_at = now() where hesap_id = v_kayit and tur = 'yenileme' and kullanildi_at is null and kapandi_at is null;
      insert into sunucu.giris_istegi (hesap_id) values (v_kayit) on conflict do nothing;
    end if;
    delete from public.takip where koc_id = auth.uid() and satir = p_satir and gun = p_gun;
    return;
  end if;

  -- Yanıtı gelmeyen istek yeniden gelirse ikinci kez uygulanmaz.
  if t.isaret = p_isaret - 'mesaj' and v_is <> 'mesaj' then return; end if;

  if v_is = 'mesaj' then
    if v_tur not in ('takildi', 'sessiz', 'uzun', 'uc') then raise exception 'Bu satırdan mesaj gitmez'; end if;
    insert into public.yazisma (ogrenci_id, koc_id) values (v_ogrenci, auth.uid()) on conflict (ogrenci_id, koc_id, veli_id) do nothing;
    select id into v_yazisma from public.yazisma where ogrenci_id = v_ogrenci and koc_id = auth.uid() and veli_id is null;
    perform public.mesaj_yap(jsonb_build_object('tur', 'gonder', 'id', v_id, 'yazisma', v_yazisma, 'yazi', p_isaret ->> 'mesaj'));
  elsif v_is = 'gorustu' and v_tur = 'konus' then
    select jsonb_build_object('konusma', coalesce(jsonb_agg(k.id), '[]')) into v_etki
    from public.konusma_istegi k join public.yazisma y on y.ogrenci_id = k.ogrenci_id where y.id = v_kayit and y.ogrenci_id = v_ogrenci and k.kapandi_at is null;
    perform public.mesaj_yap(jsonb_build_object('tur', 'gorustu', 'yazisma', v_kayit));
  elsif v_is = 'ulasilamadi' and v_tur = 'konus' then
    perform public.mesaj_yap(jsonb_build_object('tur', 'ulasilamadi', 'id', v_id, 'yazisma', v_kayit));
  elsif v_is = 'testAc' then
    update public.gorev_isareti set takildi = false where gorev_id = v_kayit and ogrenci_id = v_ogrenci and takildi;
    if not found then raise exception 'Bu test zaten açık'; end if;
    v_etki := '{"takildi": true}';
  elsif v_is = 'onayla' then
    if v_tur <> 'onay' or v_kayit <> v_ogrenci then raise exception 'Satır anlaşılmadı'; end if;
    perform public.ogrenci_onayla(v_ogrenci);
    v_etki := '{"onay": true}';
  elsif v_is = 'reddet' then
    if v_tur <> 'onay' or v_kayit <> v_ogrenci then raise exception 'Satır anlaşılmadı'; end if;
    perform public.ogrenci_reddet(v_ogrenci);
  elsif v_is = 'secim' and v_tur in ('is', 'uc') then
    v_etki := gizli.is_karari(v_ogrenci, case v_tur when 'is' then array[v_kayit] else (
      select array_agg(x::uuid order by n) from jsonb_array_elements_text(p_veri -> 'kayitlar') with ordinality z (x, n)) end, v_kod);
  elsif v_is = 'secim' and v_tur = 'incele' then
    if not public.randevu_yap(jsonb_build_object('tur', 'davet', 'id', v_id, 'yer', v_kod, 'ogrenciId', v_ogrenci, 'konu', 'Denemelerin')) then
      raise exception 'Bu yer doldu, başka saat seç';
    end if;
    v_etki := jsonb_build_object('randevu', v_id);
  elsif v_is = 'secim' and v_tur = 'baglanti' then
    perform gizli.yetki(gizli.hesabi_yonetir(v_kayit));
    v_etki := '{"baglanti": true}';
  elsif v_is not in ('secim', 'gorustu', 'ulasilamadi', 'haberVerildi', 'konusuldu', 'yarin') or v_is is null then
    raise exception 'Tanınmayan iş';
  end if;

  insert into public.takip (koc_id, ogrenci_id, gun, satir, veri, isaret, etki)
  values (auth.uid(), v_ogrenci, p_gun, p_satir, p_veri #- '{is,telefon}', p_isaret - 'mesaj', v_etki)
  on conflict (koc_id, satir, gun) do update set isaret = excluded.isaret, etki = public.takip.etki || excluded.etki, an = now();
end $$;

revoke execute on function public.koc_listem(), public.koc_isareti_yaz(date, text, jsonb, jsonb) from public, anon;
grant execute on function public.koc_listem(), public.koc_isareti_yaz(date, text, jsonb, jsonb) to authenticated, service_role;
grant execute on all functions in schema gizli to service_role;
grant all on public.takip to service_role;

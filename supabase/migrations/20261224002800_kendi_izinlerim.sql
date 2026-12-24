-- Veli onayı aranmayan (18 yaşını doldurmuş) öğrenci kendi izinlerini görür: yoklama ve velisinin görmesi.
-- Yazarken izin_degistir ve veliye_izin kullanılır. Velisi onaylayan öğrenciye boş döner.
create function public.kendi_izinlerim() returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object('id', o.id, 'yoklama', gizli.riza_var(o.id, 'yoklama'), 'yoklamaHazir', sunucu.son_metin('yoklama') is not null,
    'veliler', (select coalesce(jsonb_agg(jsonb_build_object('id', h.id, 'ad', h.ad, 'gorur', vo.ogrenci_izni_at is not null) order by h.ad, h.id), '[]')
      from public.veli_ogrenci vo join public.hesap h on h.id = vo.veli_id where vo.ogrenci_id = o.id and vo.koptu_at is null))
  from public.ogrenci o where o.id = gizli.ben_ogrenci() and not o.veli_onayi_gerekli
$$;
revoke execute on function public.kendi_izinlerim() from public, anon;
grant execute on function public.kendi_izinlerim() to authenticated, service_role;

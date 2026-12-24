-- Veli verdiği izinleri görür, haftalık yoklamaya ayrı izin verir, onayını geri alır.

-- hesap ve yoklama: izin şu an geçerli mi. yoklamaHazir: yayında yoklama metni var mı.
create function public.izinlerim() returns jsonb
language sql stable security definer set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', h.id, 'ad', h.ad, 'hesap', gizli.riza_var(h.id, 'hesap_acma'), 'kapali', h.durum = 'pasif',
    'yoklama', gizli.riza_var(h.id, 'yoklama'), 'yoklamaHazir', sunucu.son_metin('yoklama') is not null) order by h.ad, h.id), '[]')
  from public.hesap h join public.ogrenci o on o.id = h.id and o.veli_onayi_gerekli
  where h.id in (select gizli.velisi_oldugum())
$$;

-- Kimin verebileceğine riza_ver ve riza_geri_al bakar. Geri almak kısıtlı hesapta da açıktır.
create function public.izin_degistir(p_ogrenci uuid, p_tur text, p_ver boolean) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_metin uuid := sunucu.son_metin(p_tur);
begin
  if p_tur is null or p_tur not in ('hesap_acma', 'yoklama') or p_ver is null then raise exception 'Bilinmeyen izin'; end if;
  if not p_ver then
    perform public.riza_geri_al(p_ogrenci, p_tur);
    -- Yönetici panelde neden kapandığını görür.
    if p_tur = 'hesap_acma' then
      update gizli.hesap_kapanisi set neden = 'Veli onayını geri aldı' where hesap_id = p_ogrenci and neden is null;
    end if;
  else
    if v_metin is null then raise exception 'İzin metni daha hazır değil'; end if;
    perform public.riza_ver(p_ogrenci, v_metin);
  end if;
  return public.izinlerim();
end $$;

revoke execute on function public.izinlerim(), public.izin_degistir(uuid, text, boolean) from public, anon;
grant execute on function public.izinlerim(), public.izin_degistir(uuid, text, boolean) to authenticated, service_role;

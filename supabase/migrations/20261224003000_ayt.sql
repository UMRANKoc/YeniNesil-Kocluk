-- AYT denemesi: öğrenci alanını kendisi seçer, dersleri ona göre gelir.

-- Kayıtlı AYT denemesi varken alan değişmez: eski denemenin dersleri ekrandan düşerdi. Yanlış seçimi yönetici düzeltir.
create function public.alanimi_sec(p_alan text) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  o public.ogrenci;
begin
  select * into o from public.ogrenci where id = gizli.ben_ogrenci() for update;
  perform gizli.yetki(o.id is not null and o.sinav = 'YKS');
  if p_alan is null or p_alan not in ('sayisal', 'esit_agirlik', 'sozel') then raise exception 'Alanını seç'; end if;
  if o.alan = p_alan then return; end if;
  if exists (select 1 from public.deneme d join public.sinav_sablonu s on s.id = d.sablon_id where d.ogrenci_id = o.id and s.ad like 'AYT%' and d.silindi_at is null) then
    raise exception 'AYT denemen varken alan değişmez. Koçuna yaz.';
  end if;
  update public.ogrenci set alan = p_alan where id = o.id;
end $$;

revoke execute on function public.alanimi_sec(text) from public, anon, authenticated;
grant execute on function public.alanimi_sec(text) to authenticated, service_role;

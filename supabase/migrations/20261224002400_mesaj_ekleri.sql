-- Mesaja eklenen fotoğraf ve PDF. Dosyalar kapalı "ekler" deposundadır, adı kaydın numarasıdır.
-- Depoya yalnız "dosya" işlevi dokunur: yüklerken türünü ölçer, açarken isteyenin mesajı gördüğüne satır kuralıyla bakar.

-- Yalnız dosyadan oluşan mesajın yazısı boştur.
alter table public.mesaj drop constraint mesaj_govde_check;
alter table public.mesaj add constraint mesaj_govde_check check (length(govde) <= 4000);

-- Yüklenmiş, mesajı daha gönderilmemiş dosya.
create table gizli.bekleyen_ek (
  id uuid primary key,
  hesap_id uuid not null references public.hesap (id) on delete cascade,
  ad text not null check (length(ad) between 1 and 120),
  tur text not null check (tur in ('jpg', 'pdf')),
  boyut int not null check (boyut between 1 and 10485760),
  yuklendi_at timestamptz not null default now()
);
create index on gizli.bekleyen_ek (hesap_id, yuklendi_at);

-- Kaydı giden dosya depoda kalmasın: işlev bu listeyi siler.
create table gizli.silinecek_dosya (
  id uuid primary key,
  an timestamptz not null default now()
);
alter table gizli.bekleyen_ek enable row level security;
alter table gizli.silinecek_dosya enable row level security;

create function gizli.dosya_silinsin() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  -- Mesaja konan bekleyen dosya silinmiş sayılmaz.
  if not exists (select 1 from public.mesaj_eki where id = old.id) then
    insert into gizli.silinecek_dosya (id) values (old.id) on conflict do nothing;
  end if;
  return null;
end $$;
create trigger dosya_silinsin after delete on public.mesaj_eki for each row execute function gizli.dosya_silinsin();
create trigger dosya_silinsin after delete on gizli.bekleyen_ek for each row execute function gizli.dosya_silinsin();

-- Dosya ekleyebilen kişinin numarası. Yazışması olmayan ve bugün çok yükleyen ekleyemez.
create function public.ek_sahibi() returns uuid
language sql stable security definer set search_path = ''
as $$
  select auth.uid() where exists (select 1 from gizli.yazabildigim())
    and (select count(*) from gizli.bekleyen_ek where hesap_id = auth.uid()) < 20
    and (select count(*) from public.mesaj_eki e join public.mesaj m on m.id = e.mesaj_id
      where m.gonderen_id = auth.uid() and m.gonderildi_at > now() - interval '1 day') < 60
$$;

-- Mesajı yola çıkmadan yükleyen kendi dosyasını görür. Gönderilince mesaj_eki kuralı geçerli olur.
create function public.bekleyen_ekim(p_ek uuid) returns boolean
language sql stable security definer set search_path = ''
as $$ select exists (select 1 from gizli.bekleyen_ek where id = p_ek and hesap_id = auth.uid()) $$;

create function sunucu.ek_yaz(p_hesap uuid, p_id uuid, p_ad text, p_tur text, p_boyut int) returns void
language sql set search_path = ''
as $$ insert into gizli.bekleyen_ek (id, hesap_id, ad, tur, boyut) values (p_id, p_hesap, p_ad, p_tur, p_boyut) $$;

-- Her gün: bir gün içinde gönderilmeyen dosyalar bırakılır, depodan silinecekler listelenir.
create function sunucu.silinecek_dosyalar() returns setof uuid
language plpgsql set search_path = ''
as $$
begin
  delete from gizli.bekleyen_ek where yuklendi_at < now() - interval '1 day';
  return query select s.id from gizli.silinecek_dosya s order by s.an limit 500;
end $$;
create function sunucu.dosyalar_silindi(p_idler uuid[]) returns void
language sql set search_path = ''
as $$ delete from gizli.silinecek_dosya where id = any (p_idler) $$;

-- Depo. Satır kuralı yazılmadığı için tarayıcıdan doğrudan erişilemez.
do $$
begin
  if to_regclass('storage.buckets') is not null then
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    values ('ekler', 'ekler', false, 10485760, array['image/jpeg', 'application/pdf']) on conflict (id) do nothing;
  end if;
end $$;

revoke all on gizli.bekleyen_ek, gizli.silinecek_dosya from public, anon, authenticated;
grant all on gizli.bekleyen_ek, gizli.silinecek_dosya to service_role;
revoke execute on function public.ek_sahibi(), public.bekleyen_ekim(uuid), sunucu.ek_yaz(uuid, uuid, text, text, int), sunucu.silinecek_dosyalar(), sunucu.dosyalar_silindi(uuid[]) from public, anon, authenticated;
grant execute on function public.ek_sahibi(), public.bekleyen_ekim(uuid) to authenticated, service_role;
grant execute on function sunucu.ek_yaz(uuid, uuid, text, text, int), sunucu.silinecek_dosyalar(), sunucu.dosyalar_silindi(uuid[]) to service_role;

-- Kim neyi görür. Bütün satır kuralları ve izinler bu dosyadadır.
--
-- İki kilit vardır: izin (grant) tablonun hangi işleme açık olduğunu,
-- satır kuralı (policy) kimin hangi satıra ulaştığını söyler. İkisi de gerekir.
-- Kuralı olmayan tablo kimseye satır göstermez.

do $$
declare t text;
begin
  for t in select tablename from pg_tables where schemaname = 'public' loop
    execute format('alter table public.%I enable row level security', t);
  end loop;
end $$;

revoke all on all tables in schema public, gizli, sunucu from public, anon, authenticated;
revoke all on all sequences in schema public, gizli, sunucu from public, anon, authenticated;
revoke all on all functions in schema public, gizli, sunucu from public, anon, authenticated;

grant usage on schema public to anon, authenticated;
grant usage on schema gizli to authenticated;
grant usage on schema public, gizli, sunucu to service_role;
grant all on all tables in schema public, gizli, sunucu to service_role;
grant all on all sequences in schema public, gizli, sunucu to service_role;
grant execute on all functions in schema public, gizli, sunucu to service_role;

-- Satır kurallarının çağırdığı yardımcılar.
grant execute on function
  gizli.bugun(), gizli.veliye_acilis(timestamptz), gizli.rolum(), gizli.oturum_ani(), gizli.yonetici_mi(), gizli.personel_mi(), gizli.ben_ogrenci(),
  gizli.velisi_oldugum(), gizli.cocuklarim(), gizli.ogrencilerim(), gizli.hesabi_yonetir(uuid), gizli.yonettigim(), gizli.koclarim(), gizli.gorunen_kisiler(),
  gizli.yazismalarim(), gizli.yazabildigim(), gizli.randevularim(), gizli.riza_var(uuid, text)
to authenticated;

grant execute on function
  public.durumum(), public.tum_cihazlardan_cik(), public.ogrenci_onayla(uuid), public.ogrenci_reddet(uuid),
  public.hesap_kapat(uuid), public.hesap_yeniden_ac(uuid), public.koc_ata(uuid, uuid),
  public.veli_bagla(uuid, uuid), public.veli_ayir(uuid, uuid), public.davet_uret(uuid), public.giris_istekleri(),
  public.riza_ver(uuid, uuid), public.riza_geri_al(uuid, text), public.veliye_izin(uuid, boolean),
  public.baslangic_bakildi(uuid), public.program_gonder(uuid), public.program_geri_al(uuid),
  public.program_acildi(uuid), public.gorev_devret(uuid, date, int),
  public.veli_haftalik_plan(uuid, date), public.veli_haftalik_ozet(uuid, date),
  public.deneme_kaydet(uuid, uuid, text, date, jsonb), public.deneme_paylas(uuid),
  public.yazisma_ac(uuid, uuid), public.randevu_al(uuid, uuid), public.randevu_iptal(uuid),
  public.yoklama_bekleyen(), public.yoklama_oku(uuid), public.yoklama_karar_ver(uuid, text)
to authenticated;

-- Giriş yapmamış ziyaretçinin ulaşabildiği yalnız bu ikisidir.
grant execute on function public.acik_paketler(), public.baglantili_paket(uuid) to anon, authenticated;

-- ---------------------------------------------------------------- hesaplar

grant select, update (ad, soyad) on public.hesap to authenticated;
create policy oku on public.hesap for select to authenticated
  using (id in (select gizli.gorunen_kisiler()));
create policy ad_duzelt on public.hesap for update to authenticated
  using (id in (select gizli.yonettigim()) or (select gizli.yonetici_mi()))
  with check (id in (select gizli.yonettigim()) or (select gizli.yonetici_mi()));

grant select on public.giris_bilgisi to authenticated;
create policy oku on public.giris_bilgisi for select to authenticated using (
  (hesap_id = auth.uid() and (select gizli.rolum()) is not null)
  or hesap_id in (select gizli.yonettigim())
  or hesap_id in (select vo.veli_id from public.veli_ogrenci vo where vo.ogrenci_id in (select gizli.yonettigim()))
  or (select gizli.yonetici_mi())
);

grant select, insert, update (telefon), delete on public.iletisim to authenticated;
create policy oku on public.iletisim for select to authenticated using (
    hesap_id in (select gizli.yonettigim())
    or hesap_id in (select vo.veli_id from public.veli_ogrenci vo where vo.ogrenci_id in (select gizli.yonettigim()))
    or (select gizli.yonetici_mi())
);
-- Başka koçla ortak velinin numarasını yalnız yönetici değiştirir.
create policy yaz on public.iletisim for all to authenticated
  using (gizli.hesabi_yonetir(hesap_id)) with check (gizli.hesabi_yonetir(hesap_id));

grant select, update (sinav, sinav_yili, sinif, sube, alan, program, hedef, okul_durumu, dershane)
  on public.ogrenci to authenticated;
create policy oku on public.ogrenci for select to authenticated using (
  id = (select gizli.ben_ogrenci()) or id in (select gizli.cocuklarim()) or id in (select gizli.yonettigim())
);
create policy duzenle on public.ogrenci for update to authenticated
  using (id in (select gizli.yonettigim())) with check (id in (select gizli.yonettigim()));

grant select on public.veli_ogrenci to authenticated;
create policy oku on public.veli_ogrenci for select to authenticated using (
  ogrenci_id = (select gizli.ben_ogrenci())
  or (veli_id = auth.uid() and koptu_at is null and (select gizli.rolum()) = 'veli')
  or ogrenci_id in (select gizli.yonettigim())
);

grant select, insert, update on public.metin to authenticated;
create policy oku on public.metin for select to authenticated
  using (((select gizli.rolum()) is not null and yayin_at <= now()) or (select gizli.yonetici_mi()));
create policy ekle on public.metin for insert to authenticated with check ((select gizli.yonetici_mi()));
-- Yayımlanan metin değişmez, yeni sürüm eklenir.
create policy duzenle on public.metin for update to authenticated
  using ((select gizli.yonetici_mi()) and yayin_at is null) with check ((select gizli.yonetici_mi()));

grant select on public.riza to authenticated;
create policy oku on public.riza for select to authenticated using (
  ogrenci_id = (select gizli.ben_ogrenci()) or ogrenci_id in (select gizli.cocuklarim())
  or ogrenci_id in (select gizli.yonettigim())
);

grant select, insert (ogrenci_id, tur), update (sonuclandi_at) on public.veri_talebi to authenticated;
create policy oku on public.veri_talebi for select to authenticated using (
  (isteyen_id = auth.uid() and (select gizli.rolum()) is not null) or ogrenci_id in (select gizli.yonettigim())
);
create policy iste on public.veri_talebi for insert to authenticated with check (
  isteyen_id = auth.uid()
  and (ogrenci_id = (select gizli.ben_ogrenci()) or ogrenci_id in (select gizli.velisi_oldugum()))
);
create policy sonuclandir on public.veri_talebi for update to authenticated
  using (ogrenci_id in (select gizli.yonettigim())) with check (ogrenci_id in (select gizli.yonettigim()));

grant select, insert, update (deger) on public.ayar to authenticated;
create policy oku on public.ayar for select to authenticated using ((select gizli.rolum()) is not null);
create policy ekle on public.ayar for insert to authenticated with check ((select gizli.yonetici_mi()));
create policy duzenle on public.ayar for update to authenticated
  using ((select gizli.yonetici_mi())) with check ((select gizli.yonetici_mi()));

grant select on public.islem_kaydi to authenticated;
create policy oku on public.islem_kaydi for select to authenticated using ((select gizli.yonetici_mi()));

-- ---------------------------------------------------------------- ortak içerik

-- Yönetici düzenler.
grant select, insert, update, delete on
  public.ders, public.konu, public.konu_esleme, public.sinav_sablonu, public.sinav_sablonu_ders to authenticated;
create policy oku on public.ders for select to authenticated using ((select gizli.rolum()) is not null);
create policy oku on public.konu for select to authenticated using (
  ((select gizli.rolum()) is not null and onay_at is not null) or (select gizli.personel_mi())
);
create policy oku on public.konu_esleme for select to authenticated using ((select gizli.personel_mi()));
create policy oku on public.sinav_sablonu for select to authenticated using (
  ((select gizli.rolum()) is not null and yayinda) or (select gizli.personel_mi())
);
create policy oku on public.sinav_sablonu_ders for select to authenticated
  using (sablon_id in (select id from public.sinav_sablonu));

-- Koçların ortak kitaplığı ve kampları: herkes ekler, ekleyen ve yönetici düzeltir.
grant select, insert, update, delete on public.kitap, public.kitap_test, public.kamp, public.kamp_video to authenticated;
create policy oku on public.kitap for select to authenticated
  using ((select gizli.personel_mi()) or (select gizli.ben_ogrenci()) is not null);
create policy oku on public.kitap_test for select to authenticated
  using ((select gizli.personel_mi()) or (select gizli.ben_ogrenci()) is not null);
create policy oku on public.kamp for select to authenticated using (
  (select gizli.personel_mi())
  or id in (select ok.kamp_id from public.ogrenci_kamp ok where ok.ogrenci_id = (select gizli.ben_ogrenci()))
);
create policy oku on public.kamp_video for select to authenticated using (kamp_id in (select id from public.kamp));

do $$
declare
  t text;
  v_kural text;
begin
  foreach t in array array['ders', 'konu', 'konu_esleme', 'sinav_sablonu', 'sinav_sablonu_ders'] loop
    execute format('create policy ekle on public.%I for insert to authenticated with check ((select gizli.yonetici_mi()))', t);
    execute format('create policy duzenle on public.%I for update to authenticated using ((select gizli.yonetici_mi())) with check ((select gizli.yonetici_mi()))', t);
    execute format('create policy sil on public.%I for delete to authenticated using ((select gizli.yonetici_mi()))', t);
  end loop;
  foreach t in array array['kitap', 'kamp', 'kitap_test', 'kamp_video'] loop
    v_kural := case t
      when 'kitap_test' then 'kitap_id in (select k.id from public.kitap k where k.ekleyen_id = auth.uid())'
      when 'kamp_video' then 'kamp_id in (select k.id from public.kamp k where k.ekleyen_id = auth.uid())'
      else 'ekleyen_id = auth.uid()' end;
    v_kural := format('((select gizli.personel_mi()) and %s) or (select gizli.yonetici_mi())', v_kural);
    execute format('create policy ekle on public.%I for insert to authenticated with check (%s)', t, v_kural);
    execute format('create policy duzenle on public.%I for update to authenticated using (%s) with check (%s)', t, v_kural, v_kural);
    execute format('create policy sil on public.%I for delete to authenticated using (%s)', t, v_kural);
  end loop;
end $$;

grant select, insert, update, delete on public.paket to authenticated;
create policy yonet on public.paket for all to authenticated
  using ((select gizli.yonetici_mi())) with check ((select gizli.yonetici_mi()));
grant select, insert (paket_id, tutar_kurus, gecerli_at) on public.paket_fiyati to authenticated;
create policy oku on public.paket_fiyati for select to authenticated using ((select gizli.yonetici_mi()));
create policy ekle on public.paket_fiyati for insert to authenticated with check ((select gizli.yonetici_mi()));
grant select, insert on public.kayit_paketi to authenticated;
create policy oku on public.kayit_paketi for select to authenticated using ((select gizli.yonetici_mi()));
create policy ekle on public.kayit_paketi for insert to authenticated with check ((select gizli.yonetici_mi()));

-- ---------------------------------------------------------------- program

grant select, insert (ogrenci_id, sinif_dogru, okul_durumu, dershane, dershane_gunleri, gunler, bitti),
  update (ogrenci_id, sinif_dogru, okul_durumu, dershane, dershane_gunleri, gunler, bitti)
  on public.baslangic_yaniti to authenticated;
create policy oku on public.baslangic_yaniti for select to authenticated
  using (ogrenci_id = (select gizli.ben_ogrenci()) or ogrenci_id in (select gizli.yonettigim()));
create policy yaz on public.baslangic_yaniti for insert to authenticated
  with check (ogrenci_id = (select gizli.ben_ogrenci()) or ogrenci_id in (select gizli.yonettigim()));
create policy duzenle on public.baslangic_yaniti for update to authenticated
  using (ogrenci_id = (select gizli.ben_ogrenci()) or ogrenci_id in (select gizli.yonettigim()))
  with check (ogrenci_id = (select gizli.ben_ogrenci()) or ogrenci_id in (select gizli.yonettigim()));

-- Koçun yazdığı, öğrencinin okuduğu tablolar. Veli bunları göremez.
grant select, insert, update, delete on
  public.calisma_gunu, public.dershane_dersi, public.konu_takvimi, public.ogrenci_kamp to authenticated;
do $$
declare t text;
begin
  foreach t in array array['calisma_gunu', 'dershane_dersi', 'konu_takvimi', 'ogrenci_kamp'] loop
    execute format('create policy oku on public.%I for select to authenticated using (ogrenci_id = (select gizli.ben_ogrenci()) or ogrenci_id in (select gizli.yonettigim()))', t);
    execute format('create policy ekle on public.%I for insert to authenticated with check (ogrenci_id in (select gizli.yonettigim()))', t);
    execute format('create policy duzenle on public.%I for update to authenticated using (ogrenci_id in (select gizli.yonettigim())) with check (ogrenci_id in (select gizli.yonettigim()))', t);
    execute format('create policy sil on public.%I for delete to authenticated using (ogrenci_id in (select gizli.yonettigim()))', t);
  end loop;
end $$;

grant select, insert (ogrenci_id, kitap_id, yazilan_ad), update (kitap_id, durum) on public.ogrenci_kitap to authenticated;
create policy oku on public.ogrenci_kitap for select to authenticated
  using (ogrenci_id = (select gizli.ben_ogrenci()) or ogrenci_id in (select gizli.yonettigim()));
create policy ekle on public.ogrenci_kitap for insert to authenticated
  with check (ogrenci_id = (select gizli.ben_ogrenci()) or ogrenci_id in (select gizli.yonettigim()));
create policy duzenle on public.ogrenci_kitap for update to authenticated
  using (ogrenci_id in (select gizli.yonettigim())) with check (ogrenci_id in (select gizli.yonettigim()));

grant select, insert, update on public.video_ilerleme to authenticated;
create policy oku on public.video_ilerleme for select to authenticated
  using (ogrenci_id = (select gizli.ben_ogrenci()) or ogrenci_id in (select gizli.yonettigim()));
create policy ekle on public.video_ilerleme for insert to authenticated
  with check (ogrenci_id = (select gizli.ben_ogrenci()) and video_id in (select id from public.kamp_video));
create policy duzenle on public.video_ilerleme for update to authenticated
  using (ogrenci_id = (select gizli.ben_ogrenci()))
  with check (ogrenci_id = (select gizli.ben_ogrenci()) and video_id in (select id from public.kamp_video));

-- Gönderme zamanı doğrudan yazılamaz; program_gonder() yazar.
grant select, insert (id, ogrenci_id, hafta_basi, aciklama), update (aciklama)
  on public.haftalik_program to authenticated;
create policy oku on public.haftalik_program for select to authenticated using (
  (ogrenci_id = (select gizli.ben_ogrenci()) and gonderildi_at is not null) or ogrenci_id in (select gizli.yonettigim())
);
create policy ekle on public.haftalik_program for insert to authenticated
  with check (ogrenci_id in (select gizli.yonettigim()));
create policy duzenle on public.haftalik_program for update to authenticated
  using (ogrenci_id in (select gizli.yonettigim())) with check (ogrenci_id in (select gizli.yonettigim()));

grant select, insert, update (tur), delete on public.program_gunu to authenticated;
create policy oku on public.program_gunu for select to authenticated using (
  (ogrenci_id = (select gizli.ben_ogrenci()) and program_id in (select id from public.haftalik_program))
  or ogrenci_id in (select gizli.yonettigim())
);
create policy ekle on public.program_gunu for insert to authenticated
  with check (ogrenci_id in (select gizli.yonettigim()));
create policy duzenle on public.program_gunu for update to authenticated
  using (ogrenci_id in (select gizli.yonettigim())) with check (ogrenci_id in (select gizli.yonettigim()));
create policy sil on public.program_gunu for delete to authenticated
  using (ogrenci_id in (select gizli.yonettigim()));

-- Devir, gorev_devret() ile yapılır; sayısı ve önceki görev doğrudan yazılamaz. Silme yok, silindi_at yazılır.
grant select,
  insert (id, program_id, ogrenci_id, gun, sira, tur, ders_id, konu_id, baslik, kaynak, kitap_test_id, video_id,
    soru_sayisi, sure_dk, neden, bagli_id),
  update (gun, sira, tur, ders_id, konu_id, baslik, kaynak, kitap_test_id, video_id,
    soru_sayisi, sure_dk, neden, bagli_id, silindi_at)
  on public.gorev to authenticated;
create policy oku on public.gorev for select to authenticated using (
  (ogrenci_id = (select gizli.ben_ogrenci()) and silindi_at is null
    and program_id in (select id from public.haftalik_program))
  or ogrenci_id in (select gizli.yonettigim())
);
create policy ekle on public.gorev for insert to authenticated
  with check (ogrenci_id in (select gizli.yonettigim()));
create policy duzenle on public.gorev for update to authenticated
  using (ogrenci_id in (select gizli.yonettigim())) with check (ogrenci_id in (select gizli.yonettigim()));

-- Öğrenci kendi görevini işaretler. Mazeret ve kontrol koçundur; koç kapatınca öğrenci değiştiremez.
grant select, delete,
  insert (gorev_id, ogrenci_id, durum, neden, yapilan_soru, yanlis, bos, dershanede, anladi, kontrol_at),
  update (gorev_id, ogrenci_id, durum, neden, yapilan_soru, yanlis, bos, dershanede, anladi, kontrol_at)
  on public.gorev_isareti to authenticated;
create policy oku on public.gorev_isareti for select to authenticated
  using (ogrenci_id = (select gizli.ben_ogrenci()) or ogrenci_id in (select gizli.yonettigim()));
create policy ogrenci_ekle on public.gorev_isareti for insert to authenticated with check (
  ogrenci_id = (select gizli.ben_ogrenci()) and durum <> 'mazeretli' and kontrol_at is null
  and gorev_id in (select id from public.gorev)
);
create policy ogrenci_duzenle on public.gorev_isareti for update to authenticated
  using (ogrenci_id = (select gizli.ben_ogrenci()) and durum <> 'mazeretli' and kontrol_at is null)
  with check (
    ogrenci_id = (select gizli.ben_ogrenci()) and durum <> 'mazeretli' and kontrol_at is null
    and gorev_id in (select id from public.gorev)
  );
create policy ogrenci_geri_al on public.gorev_isareti for delete to authenticated
  using (ogrenci_id = (select gizli.ben_ogrenci()) and durum <> 'mazeretli' and kontrol_at is null);
create policy koc on public.gorev_isareti for all to authenticated
  using (ogrenci_id in (select gizli.yonettigim())) with check (ogrenci_id in (select gizli.yonettigim()));

-- ---------------------------------------------------------------- deneme

-- Deneme deneme_kaydet() ile girilir. veliye_acik_at yazılamaz; öğrenci yalnız deneme_paylas() ile öne alabilir.
grant select, update (ad, tarih, silindi_at) on public.deneme to authenticated;
create policy oku on public.deneme for select to authenticated using (
  (ogrenci_id = (select gizli.ben_ogrenci()) and silindi_at is null)
  or (ogrenci_id in (select gizli.cocuklarim()) and silindi_at is null and veliye_acik_at <= now())
  or ogrenci_id in (select gizli.yonettigim())
);
create policy duzenle on public.deneme for update to authenticated
  using (ogrenci_id in (select gizli.yonettigim())) with check (ogrenci_id in (select gizli.yonettigim()));

-- Öğrenci, veliye açılana dek düzeltebilir; sonra koç düzeltir.
grant select, insert, update (dogru, yanlis, bos), delete on public.deneme_ders to authenticated;
grant select, insert, delete on public.deneme_eksigi to authenticated;
grant select, insert, update (neden), delete on public.deneme_yanlis_nedeni to authenticated;
do $$
declare
  t text;
  v_yaz text := '(ogrenci_id = (select gizli.ben_ogrenci()) and deneme_id in (select d.id from public.deneme d where d.veliye_acik_at > now()))'
    ' or ogrenci_id in (select gizli.yonettigim())';
begin
  foreach t in array array['deneme_ders', 'deneme_eksigi', 'deneme_yanlis_nedeni'] loop
    execute format('create policy ekle on public.%I for insert to authenticated with check (%s)', t, v_yaz);
    -- Öğrenci ders silemez: boşaltılmış deneme veliye boş görünürdü.
    execute format('create policy sil on public.%I for delete to authenticated using (%s)', t,
      case t when 'deneme_ders' then 'ogrenci_id in (select gizli.yonettigim())' else v_yaz end);
    if t <> 'deneme_eksigi' then
      execute format('create policy duzenle on public.%I for update to authenticated using (%s) with check (%s)', t, v_yaz, v_yaz);
    end if;
  end loop;
end $$;
-- Denemeyi gören, derslerini ve eksiklerini de görür.
create policy oku on public.deneme_ders for select to authenticated using (deneme_id in (select id from public.deneme));
create policy oku on public.deneme_eksigi for select to authenticated using (deneme_id in (select id from public.deneme));
create policy oku on public.deneme_yanlis_nedeni for select to authenticated using (
  (ogrenci_id = (select gizli.ben_ogrenci()) and deneme_id in (select id from public.deneme))
  or ogrenci_id in (select gizli.yonettigim())
);
grant select on public.deneme_neti to authenticated;

grant select, insert (id, ogrenci_id, govde), update (govde), delete on public.koc_aciklamasi to authenticated;
create policy oku on public.koc_aciklamasi for select to authenticated using (
  ogrenci_id = (select gizli.ben_ogrenci())
  or (ogrenci_id in (select gizli.cocuklarim()) and veliye_acik_at <= now())
  or ogrenci_id in (select gizli.yonettigim())
);
create policy ekle on public.koc_aciklamasi for insert to authenticated
  with check (koc_id = auth.uid() and ogrenci_id in (select gizli.ogrencilerim()));
create policy duzenle on public.koc_aciklamasi for update to authenticated
  using (koc_id = auth.uid() and ogrenci_id in (select gizli.ogrencilerim()))
  with check (koc_id = auth.uid() and ogrenci_id in (select gizli.ogrencilerim()));
create policy sil on public.koc_aciklamasi for delete to authenticated
  using (koc_id = auth.uid() and ogrenci_id in (select gizli.ogrencilerim()));

-- ---------------------------------------------------------------- mesajlar (yöneticiye de kapalı)

grant select, update (yanit_gerekmiyor_at) on public.yazisma to authenticated;
create policy oku on public.yazisma for select to authenticated using (id in (select gizli.yazismalarim()));
create policy koc on public.yazisma for update to authenticated
  using (ogrenci_id in (select gizli.ogrencilerim()) and koc_id = auth.uid())
  with check (ogrenci_id in (select gizli.ogrencilerim()) and koc_id = auth.uid());

grant select, insert (id, yazisma_id, govde), update (govde) on public.mesaj to authenticated;
create policy oku on public.mesaj for select to authenticated using (yazisma_id in (select gizli.yazismalarim()));
create policy yaz on public.mesaj for insert to authenticated
  with check (gonderen_id = auth.uid() and yazisma_id in (select gizli.yazabildigim()));
create policy duzelt on public.mesaj for update to authenticated
  using (gonderen_id = auth.uid() and yazisma_id in (select gizli.yazabildigim()))
  with check (gonderen_id = auth.uid() and yazisma_id in (select gizli.yazabildigim()));

grant select, insert (yazisma_id, okundu_at), update (okundu_at) on public.mesaj_okundu to authenticated;
create policy oku on public.mesaj_okundu for select to authenticated using (yazisma_id in (select gizli.yazismalarim()));
create policy yaz on public.mesaj_okundu for insert to authenticated
  with check (hesap_id = auth.uid() and yazisma_id in (select gizli.yazismalarim()));
create policy duzenle on public.mesaj_okundu for update to authenticated
  using (hesap_id = auth.uid() and yazisma_id in (select gizli.yazismalarim()))
  with check (hesap_id = auth.uid() and yazisma_id in (select gizli.yazismalarim()));

grant select, insert (ogrenci_id), update (son_arama_at, kapandi_at) on public.konusma_istegi to authenticated;
create policy oku on public.konusma_istegi for select to authenticated
  using (ogrenci_id = (select gizli.ben_ogrenci()) or ogrenci_id in (select gizli.ogrencilerim()));
create policy iste on public.konusma_istegi for insert to authenticated
  with check (ogrenci_id = (select gizli.ben_ogrenci()));
create policy koc on public.konusma_istegi for update to authenticated
  using (ogrenci_id in (select gizli.ogrencilerim())) with check (ogrenci_id in (select gizli.ogrencilerim()));

-- ---------------------------------------------------------------- randevular

grant select, insert (id, baslangic, bitis), delete on public.uygun_saat to authenticated;
create policy oku on public.uygun_saat for select to authenticated using (
  koc_id in (select gizli.koclarim()) or (koc_id = auth.uid() and (select gizli.rolum()) = 'koc')
);
create policy ekle on public.uygun_saat for insert to authenticated
  with check (koc_id = auth.uid() and (select gizli.rolum()) = 'koc');
create policy sil on public.uygun_saat for delete to authenticated
  using (koc_id = auth.uid() and (select gizli.rolum()) = 'koc' and not dolu);

-- Bağlantıyı yalnız randevudaki kişiler görür.
grant select, insert (id, ogrenci_id, veli_id, baslangic, bitis, yuz_yuze, baglanti),
  update (baslangic, bitis, yuz_yuze, baglanti, durum) on public.randevu to authenticated;
create policy oku on public.randevu for select to authenticated using (id in (select gizli.randevularim()));
create policy ekle on public.randevu for insert to authenticated
  with check (koc_id = auth.uid() and ogrenci_id in (select gizli.ogrencilerim()));
-- İptal, saati de boşa çıkarsın diye randevu_iptal() ile yapılır.
create policy duzenle on public.randevu for update to authenticated
  using (koc_id = auth.uid() and ogrenci_id in (select gizli.ogrencilerim()) and durum <> 'iptal')
  with check (koc_id = auth.uid() and ogrenci_id in (select gizli.ogrencilerim()) and durum <> 'iptal');

grant select, insert, update on public.gorusme_notu to authenticated;
create policy koc on public.gorusme_notu for all to authenticated
  using (randevu_id in (select r.id from public.randevu r where r.koc_id = auth.uid() and (select gizli.rolum()) = 'koc'))
  with check (randevu_id in (select r.id from public.randevu r where r.koc_id = auth.uid() and (select gizli.rolum()) = 'koc'));

-- ---------------------------------------------------------------- yoklama ve koçun kayıtları

-- Öğrenci kendi yanıtını görür. Koç yoklama_oku() ile, kayda geçerek okur. Ayrı izin gerekir.
grant select, insert (ogrenci_id, hafta_basi, uyku, stres, odak, motivasyon) on public.yoklama to authenticated;
create policy oku on public.yoklama for select to authenticated using (ogrenci_id = (select gizli.ben_ogrenci()));
create policy ekle on public.yoklama for insert to authenticated with check (
  ogrenci_id = (select gizli.ben_ogrenci()) and gizli.riza_var(ogrenci_id, 'yoklama')
);
grant select on public.yoklama_goruntuleme to authenticated;
create policy oku on public.yoklama_goruntuleme for select to authenticated using ((select gizli.yonetici_mi()));

-- Özel not: yalnız yazan koç. Yönetici de göremez.
grant select, insert (id, ogrenci_id, govde), update (govde), delete on public.koc_notu to authenticated;
create policy yazan on public.koc_notu for all to authenticated
  using (koc_id = auth.uid() and ogrenci_id in (select gizli.ogrencilerim()))
  with check (koc_id = auth.uid() and ogrenci_id in (select gizli.ogrencilerim()));

grant select, insert (id, ogrenci_id, neden, kayit_id, durum), update (durum, an), delete on public.takip to authenticated;
create policy yazan on public.takip for all to authenticated
  using (koc_id = auth.uid() and ogrenci_id in (select gizli.ogrencilerim()))
  with check (koc_id = auth.uid() and ogrenci_id in (select gizli.ogrencilerim()));

-- ---------------------------------------------------------------- işlem kaydı

-- Koç notu, mesaj ve yoklama burada yoktur: yönetici bunların varlığını da görmez.
do $$
declare t text;
begin
  foreach t in array array[
    'hesap', 'iletisim', 'ogrenci', 'veli_ogrenci', 'metin', 'riza', 'ayar', 'konu', 'sinav_sablonu', 'paket', 'paket_fiyati',
    'kayit_paketi', 'haftalik_program', 'gorev', 'gorev_isareti', 'deneme', 'deneme_ders'
  ] loop
    execute format('create trigger kayit after insert or update or delete on public.%I for each row execute function gizli.kaydet()', t);
  end loop;
end $$;

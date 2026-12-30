-- Bilgilendirme metinleri girişten önce okunur. Veli ve öğrenci bilgisini siteden ister ya da sildirir.

alter table public.metin drop constraint metin_tur_check;
alter table public.metin add constraint metin_tur_check
  check (tur in ('aydinlatma', 'aydinlatma_ogrenci', 'hesap_acma', 'yoklama', 'telefon', 'tanitim'));

-- Yayındaki son metin. Taslak dönmez. Giriş işlevi çağırır.
create function sunucu.metin_oku(p_tur text) returns jsonb
language sql stable set search_path = ''
as $$
  select jsonb_build_object('govde', m.govde, 'gun', (m.yayin_at at time zone 'Europe/Istanbul')::date)
  from public.metin m where m.id = sunucu.son_metin(p_tur)
$$;

-- ---------------------------------------------------------------- bilgisini isteme ve sildirme

create unique index veri_talebi_acik on public.veri_talebi (ogrenci_id, isteyen_id, tur) where sonuclandi_at is null;

create function gizli.talep_sonu(p timestamptz) returns date
language sql immutable set search_path = ''
as $$ select (p at time zone 'Europe/Istanbul')::date + 30 $$;

create function public.veri_taleplerim() returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
begin
  perform gizli.yetki(gizli.rolum() in ('ogrenci', 'veli'));
  return jsonb_build_object(
    'kisitli', gizli.kisitli_mi(),
    'kisiler', (select coalesce(jsonb_agg(jsonb_build_object('id', h.id, 'ad', h.ad) order by h.ad, h.id), '[]') from public.hesap h
      where h.id = gizli.ben_ogrenci() or h.id in (select gizli.velisi_oldugum())),
    'talepler', (select coalesce(jsonb_agg(jsonb_build_object('id', t.id, 'kisi', t.ogrenci_id, 'tur', t.tur,
        'gun', (t.istendi_at at time zone 'Europe/Istanbul')::date, 'son', gizli.talep_sonu(t.istendi_at),
        'bitti', (t.sonuclandi_at at time zone 'Europe/Istanbul')::date) order by t.istendi_at desc, t.id), '[]')
      from public.veri_talebi t where t.isteyen_id = auth.uid()));
end $$;

-- Aynı açık istek ikinci kez yazılmaz.
create function public.veri_iste(p_ogrenci uuid, p_tur text) returns jsonb
language plpgsql security definer set search_path = ''
as $$
begin
  perform gizli.yetki(p_ogrenci = gizli.ben_ogrenci() or (p_ogrenci in (select gizli.velisi_oldugum()) and not gizli.kisitli_mi()));
  insert into public.veri_talebi (ogrenci_id, tur) values (p_ogrenci, p_tur)
  on conflict (ogrenci_id, isteyen_id, tur) where sonuclandi_at is null do nothing;
  return public.veri_taleplerim();
end $$;

create function public.veri_talepleri() returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
begin
  perform gizli.yetki(gizli.yonetici_mi());
  return (select coalesce(jsonb_agg(jsonb_build_object('id', t.id, 'ogr', t.ogrenci_id, 'isteyen', case when t.isteyen_id = t.ogrenci_id then 'Kendisi' else 'Velisi ' || i.ad end,
      'tur', t.tur, 'gun', (t.istendi_at at time zone 'Europe/Istanbul')::date, 'son', gizli.talep_sonu(t.istendi_at)) order by t.istendi_at, t.id), '[]')
    from public.veri_talebi t join public.hesap i on i.id = t.isteyen_id where t.sonuclandi_at is null);
end $$;

create function public.veri_talebi_bitir(p_id uuid) returns void
language plpgsql security definer set search_path = ''
as $$
declare t public.veri_talebi;
begin
  perform gizli.yetki(gizli.yonetici_mi());
  update public.veri_talebi set sonuclandi_at = now() where id = p_id and sonuclandi_at is null returning * into t;
  if t.id is null then raise exception 'Bu istek artık beklemiyor.'; end if;
  insert into public.islem_kaydi (yapan_id, tablo, islem, kayit_id, ogrenci_id, tur, yazi)
  values (auth.uid(), 'panel', 'talepBitir', t.ogrenci_id::text, t.ogrenci_id, 'Hesap',
    case t.tur when 'silme' then 'silme isteği yanıtlandı' else 'bilgi isteği yanıtlandı' end);
end $$;

revoke execute on function sunucu.metin_oku(text), gizli.talep_sonu(timestamptz), public.veri_taleplerim(), public.veri_iste(uuid, text),
  public.veri_talepleri(), public.veri_talebi_bitir(uuid) from public, anon, authenticated;
grant execute on function sunucu.metin_oku(text) to service_role;
grant execute on function public.veri_taleplerim(), public.veri_iste(uuid, text), public.veri_talepleri(), public.veri_talebi_bitir(uuid) to authenticated, service_role;

-- ---------------------------------------------------------------- metinler

-- Veri sorumlusunun adı, adresi ve iletişimi depoda durmaz, çağrılırken verilir. Her çağrı yeni sürüm yayınlar.
-- Yoklama metni bilerek yok: yayınlanmadıkça uyku ve stres soruları kimseye sorulmaz.
create function sunucu.metinleri_yayinla(p_ad text, p_adres text, p_iletisim text) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  m record;
begin
  if length(btrim(p_ad)) < 3 or length(btrim(p_adres)) < 10 or length(btrim(p_iletisim)) < 6 or p_ad || p_adres || p_iletisim ~ '[\[\]]' then
    raise exception 'Ad, adres ve iletişim tam yazılmalı.';
  end if;
  for m in select * from (values
    ('aydinlatma', $m$Bu metin, sizin ve çocuğunuzun kişisel verilerini nasıl kullandığımızı anlatır.

## Biz kimiz?
Verilerden sorumlu olan (veri sorumlusu): {ad}
Adres: {adres}
İletişim: {iletisim}

## Neyi, neden kullanıyoruz?
- Çocuğunuzun adı, soyadı, sınıfı, sınavı, hedefi, okul ve dershane durumu: hesabını açmak ve programını hazırlamak için.
- Programı, müsait günleri, görevleri, kitapları, videoları ve denemeleri: çalışmasını planlamak ve izlemek için.
- Koçla yazışmalar, ekler, randevular, görüşme notları ve koçun notları: koçluk hizmetini vermek için.
- Adınız, soyadınız ve telefonunuz, varsa çocuğunuzun telefonu: veli olduğunuzu doğrulamak ve size ulaşmak için.
- Paket ve ücret kaydı: kaydı ve ödemeyi yürütmek için.
- Giriş kayıtları (IP adresi, tarayıcı bilgisi, oturum zamanı), işlem ve onay kayıtları: hesapları korumak ve onayınızı gösterebilmek için.
TC kimlik numarası ve ev adresi istemiyoruz.

## Hangi hukuki sebeple?
6698 sayılı Kanunun 5. maddesine göre: koçluk sözleşmesinin kurulması ve yürütülmesi (5/2-c), ödeme kayıtlarında ayrıca hukuki yükümlülük (5/2-ç), giriş ve işlem kayıtlarında hesap güvenliği için meşru menfaat (5/2-f).

## Bilgileri nasıl topluyoruz?
Siteye sizin, çocuğunuzun, koçun ve yöneticinin yazdıklarından, yüklenen dosyalardan ve sizinle yaptığımız telefon görüşmesinden, elektronik yolla.

## Kim görür?
- Koç ve site yöneticisi, işi için gereken kadarını görür.
- Çocuğunuzun koçuyla yazışması ve koçun özel notu size ve yöneticiye gösterilmez.
- Sizin koçla yazışmanız çocuğunuza ve yöneticiye gösterilmez.
- Çocuğunuzun güvenliğinden endişe edilirse gereken kişi ve kurumlara haber verilebilir.

## Bilgiler nerede duruyor?
Kayıtlar yurt dışında, Supabase adlı şirketin Almanya’daki (Frankfurt) sunucusunda saklanır. Destek ve işletme için Supabase’in Singapur ve ABD’deki şirketleri erişebilir. Site dosyalarını Cloudflare sunar ve ziyaretçinin IP adresini görür. Hatırlatmaları açarsanız cihazınızın bildirim adresi Google, Apple, Mozilla ya da Microsoft’a gider, içinde ad ve ders yazmaz. Koç giriş bağlantısını WhatsApp ile gönderir.
Kanunun yurt dışına aktarım için istediği standart sözleşme işlemleri (madde 9) henüz tamamlanmadı.

## Ne kadar saklıyoruz?
Çocuğunuzun kayıtlarını, sınavını izleyen yılın 1 Temmuz’undan sonra sileriz. Daha erken silinmesini isteyebilirsiniz. İşlem kaydında ad kalmaz, “Silinmiş hesap” yazar. Kanunun daha uzun saklamamızı istediği ödeme kayıtları o süre boyunca kalır.

## Haklarınız (madde 11)
- Verilerin işlenip işlenmediğini, amacını ve amacına uygun kullanılıp kullanılmadığını öğrenmek, bilgi istemek
- Yurt içinde ve yurt dışında kime aktarıldığını bilmek
- Eksik ya da yanlış verinin düzeltilmesini, şartları varsa silinmesini istemek
- Düzeltme ve silmenin, verinin aktarıldığı kişilere bildirilmesini istemek
- Yalnız otomatik sistemlerle yapılan analiz sonucunda aleyhinize çıkan sonuca itiraz etmek
- Kanuna aykırı işleme yüzünden zarara uğrarsanız zararın giderilmesini istemek

## Nasıl başvurursunuz?
Hesabım bölümündeki “Bilgilerimiz” ekranından isteyebilir ya da yukarıdaki adrese ve iletişim bilgisine yazabilirsiniz. En geç 30 gün içinde yanıt veririz. Yanıt alamazsanız ya da yanıtı yeterli bulmazsanız Kişisel Verileri Koruma Kuruluna şikâyette bulunabilirsiniz.$m$),
    ('aydinlatma_ogrenci', $m$Bu siteyi {ad} yönetiyor. Bilgilerinden biz sorumluyuz.

## Neyi tutuyoruz?
Adını, sınıfını, hedefini, okul ve dershane durumunu, varsa telefonunu, müsait günlerini, programını, görevlerini, kitaplarını, denemelerini, randevularını ve koçunla yazışmanı. Hesabını korumak için giriş kayıtlarını da tutuyoruz: internet adresin (IP), tarayıcın ve giriş zamanın.

## Neden?
Koçun sana uygun program hazırlasın ve yardım edebilsin diye. Dayanağımız koçluk sözleşmesi.

## Nasıl topluyoruz?
Senin, velinin, koçunun ve yöneticinin siteye yazdıklarından ve yüklediğin dosyalardan.

## Kim ne görür?
- Koçun: çalışmalarını, denemelerini ve ona yazdıklarını.
- Velin: haftalık planını, özetini ve 24 saat sonra denemelerini. Koçunla yazışmanı ve “Çalışamam” dediğin günleri görmez.
- Yönetici: programını ve denemelerini. Yazışmanı görmez.
Bir istisna var: koçun güvenliğinden endişe ederse sana yardım edebilecek bir yetişkine haber verebilir. Bu kişi ailen olmak zorunda değil.

## Bilgilerin nerede?
Yurt dışında, Almanya’daki bir sunucuda. Bu hizmeti Supabase adlı şirketten alıyoruz.

## Ne zaman silinir?
Sınavından sonraki yıl, 1 Temmuz’dan sonra.

## Ne isteyebilirsin?
Neyi, neden tuttuğumuzu ve kime verdiğimizi sorabilirsin. Yanlışı düzeltmemizi, bilgilerini silmemizi, bunu bilgilerini alanlara da bildirmemizi isteyebilirsin. Yalnız bilgisayarın çıkardığı, aleyhine bir sonuca itiraz edebilirsin. Zarar gördüysen giderilmesini isteyebilirsin.

## Nasıl istersin?
Bugün ekranının altındaki “Bilgilerim” bölümünden ya da şuraya yazarak: {iletisim}, {adres}. En geç 30 gün içinde yanıt veririz. Yanıtımız yetmezse Kişisel Verileri Koruma Kuruluna başvurabilirsin.$m$),
    ('hesap_acma', 'Adı yukarıda yazan öğrencinin velayet hakkına sahip velisiyim ya da vasisiyim. Hesabının açılmasına ve koçluk hizmeti almasına izin veriyorum. Bu izni dilediğim zaman geri alabilirim. Geri alırsam hesap kapanır.')
  ) x (tur, govde) loop
    insert into public.metin (tur, surum, govde, yayin_at)
    values (m.tur, 1 + coalesce((select max(surum) from public.metin where tur = m.tur), 0),
      replace(replace(replace(m.govde, '{ad}', btrim(p_ad)), '{adres}', btrim(p_adres)), '{iletisim}', btrim(p_iletisim)), now());
  end loop;
end $$;
revoke execute on function sunucu.metinleri_yayinla(text, text, text) from public, anon, authenticated;
grant execute on function sunucu.metinleri_yayinla(text, text, text) to service_role;

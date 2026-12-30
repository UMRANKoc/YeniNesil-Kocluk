create extension if not exists http with schema extensions;
create schema if not exists supabase_migrations;
create table if not exists supabase_migrations.schema_migrations (version text primary key, statements text[], name text);
do $kur$
declare d record; y text;
begin
  for d in select * from (values
    ('20261224000100', 'temel', 'ee4e5eb93242bf38b0edbd87c1503c22b41471ef47d45eeb7d252e179144c763'),
    ('20261224000200', 'icerik', '55cfe0377daaeb64372f24ddd2590627442da331bc9dd0c09cd7d1331da2ca69'),
    ('20261224000300', 'program', '86a5458cbc3a0d147a32a6015a31e59c450af20bc767fa69d7a677ac798d0943'),
    ('20261224000400', 'iletisim_ve_olcme', '4d50fca7e60369aae90495b31c9b03f70c8d8d1c00ec17d891662d4f6ddc1516'),
    ('20261224000500', 'sunucu', '50fe0c644cd7ebc52ed3351c28cb1a484e57da9fdc40c9c37cb3b592ae77334a'),
    ('20261224000600', 'islemler', 'ce1132ce5e8490c95c5382c9f182bf373dc942b5d1064f7310fda75a873bc9aa'),
    ('20261224000700', 'yetkiler', '774b8ca14cedf19eaafbdc4f848d3a90f296360d2296c75dd28552c9dd08195a'),
    ('20261224000800', 'karne', '96668e0eb07202da775bcc5e83dcb81e4da0db4de313cb82a23dd34788513725'),
    ('20261224000900', 'mesaj_ve_kitap', 'bd0e9e6e0c287fc50113ab87ba0a6ceb676bd47552293400f83ebb68114c0d6f'),
    ('20261224001000', 'veli_dogrulama', '08e66ebd0c459dbc96e4e09ccc7a9eaa2a942158ed67f230e95d63dbfd701c4a'),
    ('20261224001100', 'haftalik_gunler', '70cdb2aaf51e1ba2e85013df6d2ce6cae2cc13c1ae671e9afa4574341fa29126'),
    ('20261224001200', 'ogrenci_kodu', '7e765cc876abb0b763709eae2a546c353409d35d339c78f0a1fdc4285bbb5f5a'),
    ('20261224001300', 'giris_kapisi', '55d701d771aea388291298e7c66ec743658ee0d50e5c7a040036ccc5190ee1b8'),
    ('20261224001400', 'program_yazma', 'e0fd4d8a1fc3399470505d5d36a20f7b5c208a5b9751b3c3f344fccd470e1a3e'),
    ('20261224001500', 'deneme_yazma', '1685d3952a16a6985be386930d11196ca22297033d4d33bfaee6e171d1eb3c07'),
    ('20261224001600', 'randevu', '21a9fd2433911e809eb3d4d3bb555bd8f5df98e3a0b3037ede5c44fd618ac0cd'),
    ('20261224001700', 'yoklama', '05c1a8dffcc43aeebbca66294a39a09223897a3408fc1f6f9be74b9520fada90'),
    ('20261224001800', 'mesaj_ekrani', '6f6490441f98b4e7d07dd37bb98a966e09a157c761920c5074d6c8fdd6d308c2'),
    ('20261224001900', 'koc_listesi', '380d1976fd3a6efb482693f7823499716b66e970bd86d889a6d261186d805ac1'),
    ('20261224002000', 'kitap_ekrani', 'd4cb122b3aa08b61148a9a2a0071c6d2dcdf7eab616f04d414af40662404d842'),
    ('20261224002100', 'kamp_ekrani', '2fc832a5765462b8e7704cfd1dcc783183dbfeba001c32a275b79e955d2e2a90'),
    ('20261224002200', 'yonetim_paneli', '61d47d6111eb999793e60fd9e70cc640b218618c49e6354bddbc561af3c2c55b'),
    ('20261224002300', 'karne_ekrani', 'ad02944239410e2242532010139f82a77113ed7f986e951adf21aa1feaf68516'),
    ('20261224002400', 'mesaj_ekleri', 'f2b6f9b4b86cc3ffb68ef79d27c6e6a1d4a6ec5708ccdfb3dcc6f593122b86da'),
    ('20261224002500', 'veli_izinleri', '1ab8635ad8cd06f075dbcfcc0d3744b1ac8fcc57ae9c1b578318da19366750f2'),
    ('20261224002600', 'sabit_gorusme', '671408e2d2a1be952eb9a46f6fbb43dd37f86433cd55daaa025f24617f2cd5c5'),
    ('20261224002700', 'zamanlanmis', 'f43d46e3d441056352ee31a2a13cbd4066c626c757045b49adaac03d2ca12242'),
    ('20261224002800', 'kendi_izinlerim', '73865c2c19030d3483673492e53a0d3b9df9ab7b22aa4848d3133cd1a210ef1f'),
    ('20261224002900', 'toplu_isler', '49379c4c4c3af961829f9d1b7f5599c93073d54dbc5ad8dd8caa98485afbeefc'),
    ('20261224003000', 'ayt', 'ef98dd3238c810a54e702a137cf19f48f4c552a38213808482f4955a4946bf19'),
    ('20261224003100', 'hatirlatma', 'b668f3ed7485bad6c1e64ed7d8516e84ccd71221c0a6f811772024d660fa7001'),
    ('20261224003200', 'kurulum', 'b38b8e5e1313ead850a8592eb3ee3ad5c0df5ef1a7e8e4cbee9ef2ce19d69fff'),
    ('20261224003300', 'metin_ve_talep', '083ffa75219d7b8f6ac3468f1994a0a70366459c336f00beca8a454b5454f709')
  ) v (surum, ad, ozet) order by surum loop
    continue when exists (select 1 from supabase_migrations.schema_migrations m where m.version = d.surum or m.name = d.ad);
    select content into y from extensions.http_get('https://raw.githubusercontent.com/UMRANKoc/YeniNesil-Kocluk/12dfe8b46483a0121f82c787109e061c55162024/supabase/migrations/' || d.surum || '_' || d.ad || '.sql');
    if encode(sha256(convert_to(y, 'UTF8')), 'hex') <> d.ozet then raise exception '% indirilemedi ya da değişmiş', d.ad; end if;
    execute y;
    insert into supabase_migrations.schema_migrations (version, name) values (d.surum, d.ad);
  end loop;
  -- Konular yalnız boş kuruluma yüklenir: panelde silinen konu geri gelmesin.
  for d in select * from (values
    ('lgs_konulari', 'c645c4ca233c1f6e102e81b1441a8e529df098ed8e1d580722a43162808dd61a'),
    ('sinav_sablonlari', '4339358fadd04b3c357982a0471dff784a87771af982b686d7e7f2c3fd09f7d8')
  ) v (ad, ozet) loop
    continue when d.ad = 'lgs_konulari' and exists (select 1 from public.konu);
    select content into y from extensions.http_get('https://raw.githubusercontent.com/UMRANKoc/YeniNesil-Kocluk/12dfe8b46483a0121f82c787109e061c55162024/supabase/icerik/' || d.ad || '.sql');
    if encode(sha256(convert_to(y, 'UTF8')), 'hex') <> d.ozet then raise exception '% indirilemedi ya da değişmiş', d.ad; end if;
    execute y;
  end loop;
end $kur$;
drop extension http;
notify pgrst, 'reload schema';

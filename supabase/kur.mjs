// Veritabanını kuran tek SQL'i yazdırır. Dosyaları veritabanı GitHub'dan kendisi indirir, özetlerini denetler, uygulanmamışları sırayla çalıştırır, konuları ve deneme ayarlarını yükler.
//   node supabase/kur.mjs <commit>          Yalnız ana dala girmiş, değişmeyecek bir commit verilir.
// Çıktısı supabase/kur.sql dosyasında da durur ki telefondan kısa bir SQL ile çalıştırılabilsin (README, Kısa yol).
// Hepsi tek işlemdir: biri hata verirse hiçbiri kalmaz. Yeniden çalıştırmak zararsızdır.
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';

const [commit, kok = `https://raw.githubusercontent.com/UMRANKoc/YeniNesil-Kocluk/${commit}`] = process.argv.slice(2);
if (!/^[\da-f]{40}$/.test(commit ?? '')) throw new Error('40 haneli commit gerekir');
const yer = new URL('./migrations/', import.meta.url);
const dosyalar = readdirSync(yer).filter((f) => f.endsWith('.sql')).sort().map((f) => {
  const [, surum, ad] = /^(\d+)_(\w+)\.sql$/.exec(f);
  return `('${surum}', '${ad}', '${createHash('sha256').update(readFileSync(new URL(f, yer))).digest('hex')}')`;
});
const icerik = ['lgs_konulari', 'sinav_sablonlari'].map((ad) => `('${ad}', '${createHash('sha256').update(readFileSync(new URL(`./icerik/${ad}.sql`, import.meta.url))).digest('hex')}')`);
console.log(`create extension if not exists http with schema extensions;
create schema if not exists supabase_migrations;
create table if not exists supabase_migrations.schema_migrations (version text primary key, statements text[], name text);
do $kur$
declare d record; y text;
begin
  for d in select * from (values
    ${dosyalar.join(',\n    ')}
  ) v (surum, ad, ozet) order by surum loop
    continue when exists (select 1 from supabase_migrations.schema_migrations m where m.version = d.surum or m.name = d.ad);
    select content into y from extensions.http_get('${kok}/supabase/migrations/' || d.surum || '_' || d.ad || '.sql');
    if encode(sha256(convert_to(y, 'UTF8')), 'hex') <> d.ozet then raise exception '% indirilemedi ya da değişmiş', d.ad; end if;
    execute y;
    insert into supabase_migrations.schema_migrations (version, name) values (d.surum, d.ad);
  end loop;
  -- Konular yalnız boş kuruluma yüklenir: panelde silinen konu geri gelmesin.
  for d in select * from (values
    ${icerik.join(',\n    ')}
  ) v (ad, ozet) loop
    continue when d.ad = 'lgs_konulari' and exists (select 1 from public.konu);
    select content into y from extensions.http_get('${kok}/supabase/icerik/' || d.ad || '.sql');
    if encode(sha256(convert_to(y, 'UTF8')), 'hex') <> d.ozet then raise exception '% indirilemedi ya da değişmiş', d.ad; end if;
    execute y;
  end loop;
end $kur$;
drop extension http;
notify pgrst, 'reload schema';`);

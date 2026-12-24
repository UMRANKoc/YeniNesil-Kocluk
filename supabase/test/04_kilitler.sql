-- Yapının kendisi: ileride eklenen bir tablo veya işlem açık kalırsa burada yakalanır.

select test.sonuc('her tabloda satır kuralı açık', count(*) = 0, string_agg(relname, ', '))
from pg_class where relnamespace = 'public'::regnamespace and relkind in ('r', 'p') and not relrowsecurity;

select test.sonuc('görünümler bakanın yetkisiyle çalışır', count(*) = 0, string_agg(relname, ', '))
from pg_class where relnamespace = 'public'::regnamespace and relkind in ('v', 'm')
  and not coalesce(reloptions @> array['security_invoker=true'], false);

select test.sonuc('ziyaretçinin hiçbir tabloda izni yok', count(*) = 0, string_agg(c.relname, ', '))
from pg_class c where c.relnamespace in ('public'::regnamespace, 'gizli'::regnamespace, 'sunucu'::regnamespace) and c.relkind in ('r', 'v', 'm', 'p')
  and (has_table_privilege('anon', c.oid, 'select,insert,update,delete,truncate,references,trigger') or has_any_column_privilege('anon', c.oid, 'select,insert,update'));

select test.sonuc('ziyaretçi yalnız iki işlemi çağırır', array_agg(p.proname::text order by p.proname::text) = '{acik_paketler,baglantili_paket}', string_agg(p.proname, ', '))
from pg_proc p where p.pronamespace in ('public'::regnamespace, 'gizli'::regnamespace, 'sunucu'::regnamespace) and has_function_privilege('anon', p.oid, 'execute');

select test.sonuc('giriş yapan kişi sunucu bölümüne ulaşamaz', not has_schema_privilege('authenticated', 'sunucu', 'usage')
  and not has_schema_privilege('anon', 'sunucu', 'usage') and not has_schema_privilege('anon', 'gizli', 'usage'));

select test.sonuc('giriş yapan kişi sunucu işlemi çağıramaz', count(*) = 0, string_agg(p.proname, ', '))
from pg_proc p where p.pronamespace = 'sunucu'::regnamespace and has_function_privilege('authenticated', p.oid, 'execute');

select test.sonuc('gizli tablolara giriş yapan da ulaşamaz', count(*) = 0, string_agg(c.relname, ', '))
from pg_class c where c.relnamespace in ('gizli'::regnamespace, 'sunucu'::regnamespace) and c.relkind = 'r'
  and has_any_column_privilege('authenticated', c.oid, 'select,insert,update');

select test.sonuc('kimse tabloyu boşaltamaz', count(*) = 0, string_agg(c.relname, ', '))
from pg_class c where c.relnamespace = 'public'::regnamespace and c.relkind = 'r'
  and has_table_privilege('authenticated', c.oid, 'truncate,references,trigger');

select test.sonuc('her işlemin arama yolu sabit', count(*) = 0, string_agg(p.proname, ', '))
from pg_proc p where p.pronamespace in ('public'::regnamespace, 'gizli'::regnamespace, 'sunucu'::regnamespace)
  and not coalesce(p.proconfig @> array['search_path=""'], false);

-- Sonradan eklenen tablo ve işlem kendiliğinden açılmaz.
create table public.sonradan (id int);
create function public.sonradan_islem() returns int language sql as 'select 1';
select test.sonuc('yeni tablo kapalı başlar', not has_table_privilege('authenticated', 'public.sonradan', 'select') and not has_table_privilege('anon', 'public.sonradan', 'select'));
select test.sonuc('yeni işlem kapalı başlar', not has_function_privilege('authenticated', 'public.sonradan_islem()', 'execute') and not has_function_privilege('anon', 'public.sonradan_islem()', 'execute'));

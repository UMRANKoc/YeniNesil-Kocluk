#!/usr/bin/env bash
# Geçici bir PostgreSQL açar, Supabase'in rollerini taklit eder, bütün dosyaları
# sırayla uygular ve testleri çalıştırır. Bitince geçici veritabanını siler.
#   bash supabase/test/calistir.sh
set -euo pipefail

kok="$(cd "$(dirname "$0")/.." && pwd)"
bin="$(dirname "$(command -v initdb || ls -d /usr/lib/postgresql/*/bin/initdb 2>/dev/null | sort -V | tail -1)")"
[ -x "$bin/initdb" ] || { echo "PostgreSQL 16 veya üstü gerekli"; exit 1; }
gecici="$(mktemp -d)"

# PostgreSQL root olarak çalışmaz.
if [ "$(id -u)" = 0 ]; then chown postgres "$gecici"; pg() { runuser -u postgres -- "$@"; }; else pg() { "$@"; }; fi
trap 'pg "$bin/pg_ctl" -D "$gecici/veri" -m immediate stop >/dev/null 2>&1 || true; rm -rf "$gecici"' EXIT

pg "$bin/initdb" -D "$gecici/veri" -U supabase_admin -A trust -E UTF8 --locale=C >/dev/null
pg "$bin/pg_ctl" -D "$gecici/veri" -o "-c listen_addresses='' -k $gecici" -l "$gecici/gunluk" -w start >/dev/null

export PGHOST="$gecici" PGOPTIONS='-c client_min_messages=warning'
calistir() { "$bin/psql" -X -q -A -t -v ON_ERROR_STOP=1 -U "$1" -d "$2" -f "$3"; }

"$bin/createdb" -U supabase_admin kocluk
calistir supabase_admin kocluk "$kok/test/supabase_taklidi.sql"
for f in "$kok"/migrations/*.sql; do calistir postgres kocluk "$f"; done
calistir postgres kocluk "$kok/test/uydurma_veri.sql"

cikti="$gecici/cikti"
: > "$cikti"
i=0
for f in "$kok"/test/[0-9]*.sql; do
  # Her test dosyası temiz kopyada çalışır.
  i=$((i + 1))
  "$bin/createdb" -U supabase_admin -T kocluk "t$i"
  echo "# $(basename "$f")" | tee -a "$cikti"
  calistir postgres "t$i" "$f" 2>&1 | sed -E '/^[tf|]*$/d' | tee -a "$cikti"
done

gecen="$(grep -c '^tamam' "$cikti" || true)"
kalan="$(grep -c '^HATA' "$cikti" || true)"
echo
echo "$gecen test geçti, $kalan test kaldı"
[ "$kalan" = 0 ] && [ "$gecen" -gt 0 ]

#!/usr/bin/env bash
# Sitenin gerçek sunucu kodunu, Supabase'in kendi parçalarına karşı uydurma kişilerle dener. Docker gerekir.
#   bash supabase/test/sunucu/calistir.sh          kurar, dener, siler
#   bash supabase/test/sunucu/calistir.sh ac       kurar ve açık bırakır
#   bash supabase/test/sunucu/calistir.sh kurulum  gerçek kurulumu dener: örnek veri yok, dosyaları veritabanı indirir
#   bash supabase/test/sunucu/calistir.sh kapat    siler
set -euo pipefail
cd "$(dirname "$0")/../../.."
yer=supabase/test/sunucu
gecici=/tmp/kocluk-deneme
ISLEVLER="giris videolar dosya hatirlat"
chmod 755 "$gecici" 2>/dev/null || mkdir -p "$gecici"; for ad in $ISLEVLER; do mkdir -p "$gecici/$ad"; chmod 755 "$gecici/$ad"; done

export GIZLI=yalniz-yerel-deneme-icin-uydurma-anahtar ISLEV="$gecici"
jeton() { node -e '
  const c = require("crypto"), b = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
  const g = b({ alg: "HS256", typ: "JWT" }) + "." + b({ role: process.argv[1], iss: "deneme", exp: 4102444800 });
  console.log(g + "." + c.createHmac("sha256", process.env.GIZLI).update(g).digest("base64url"))' "$1"; }
export SUNUCU_ANAHTARI="$(jeton service_role)" ACIK_ANAHTAR="$(jeton anon)"
dc() { docker compose -f "$yer/docker-compose.yml" "$@"; }

kapat() {
  dc down -v >/dev/null 2>&1 || true
  [ -f "$gecici/kapi.pid" ] && kill "$(cat "$gecici/kapi.pid")" 2>/dev/null || true
  rm -f "$gecici/kapi.pid"
}
[ "${1:-}" = kapat ] && { kapat; exit 0; }
[ "${1:-}" = ac ] || trap kapat EXIT
kapat

# İşlevler tek dosyaya çevrilir ki deneme sırasında internetten paket inmesin.
for ad in $ISLEVLER; do ISLEV_ADI=$ad npx vite build --config "$yer/islev.config.ts" --logLevel warn; done

sql() { dc exec -T -e PGPASSWORD=postgres vt psql -q -h localhost -d postgres -v ON_ERROR_STOP=1 -U "$1" >/dev/null; }
dc up -d --wait vt
until echo "select 1" | sql supabase_admin 2>/dev/null; do sleep 1; done
echo "alter role authenticator password 'postgres'; alter role supabase_auth_admin password 'postgres'; alter role supabase_storage_admin password 'postgres';" | sql supabase_admin
dc up -d
for _ in $(seq 60); do curl -sf --noproxy '*' http://127.0.0.1:55499/health >/dev/null && break; sleep 1; done
for _ in $(seq 60); do curl -sf --noproxy '*' http://127.0.0.1:55450/status >/dev/null && break; sleep 1; done
if [ "${1:-}" = kurulum ]; then
  sor() { dc exec -T -e PGPASSWORD=postgres vt psql -qAtX -h localhost -d postgres -v ON_ERROR_STOP=1 -U postgres; }
  python3 -m http.server 55480 --directory . >/dev/null 2>&1 & dosyaci=$!
  trap 'kill $dosyaci 2>/dev/null || true; kapat' EXIT
  for _ in 1 2; do node supabase/kur.mjs "$(printf 'a%.0s' {1..40})" http://host.docker.internal:55480 | sql postgres; done
  echo "select sunucu.kurulumu_tamamla('http://host.docker.internal:55421')" | sql postgres
  ILK_YONETICI="$(echo "select * from sunucu.ilk_yonetici('Örnek', 'Kişi')" | sor)"
  ZAMANLAYICI="$(echo "select sunucu.islev_ayarlari() ->> 'islev_anahtari'" | sor)"
  export ILK_YONETICI ZAMANLAYICI
  # Boş veritabanına bakarak açılan API, yeni şemayı arada bir yeniden okur.
  for _ in $(seq 60); do curl -sf --noproxy '*' -H "Authorization: Bearer $SUNUCU_ANAHTARI" -H 'Content-Profile: sunucu' -X POST http://127.0.0.1:55430/rpc/islev_ayarlari >/dev/null && break; sleep 1; done
else
  for f in supabase/migrations/*.sql supabase/test/uydurma_veri.sql "$yer/hazirla.sql"; do sql postgres < "$f"; done
fi
node "$yer/kapi.mjs" > "$gecici/kapi.log" 2>&1 & echo $! > "$gecici/kapi.pid"
sleep 2

[ "${1:-}" = ac ] && { echo "Açık: http://localhost:55421"; exit 0; }
npx vitest run --config "$yer/vitest.config.ts"

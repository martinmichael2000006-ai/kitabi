#!/usr/bin/env bash
# بيطبّق shim + migrations 0001..0005 + seed.sql على قاعدة Postgres فاضية، وبيوقف عند أول خطأ.
# الاستخدام:  DATABASE_URL=postgres://user:pass@localhost:5432/kitabi_test supabase/test/run.sh
# تنبيه: استخدم قاعدة تجريبية فاضية. الـ shim بيعمل أدوار وسكيما auth تقليد لـ Supabase.
set -euo pipefail
: "${DATABASE_URL:?لازم تحدد DATABASE_URL لقاعدة تجريبية فاضية}"
cd "$(dirname "$0")/.."
for f in test/00_supabase_shim.sql migrations/000{1,2,3,4,5}_*.sql seed.sql; do
  echo "→ $f"
  psql "$DATABASE_URL" -X -q -v ON_ERROR_STOP=1 -f "$f" 2>&1 | grep -v 'NOTICE' || true
  [ "${PIPESTATUS[0]}" -eq 0 ] || { echo "فشل: $f" >&2; exit 1; }
done
echo "تمام: كل الملفات اتطبّقت."

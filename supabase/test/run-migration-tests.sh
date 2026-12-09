#!/usr/bin/env bash
# بيطبّق shim + كل migrations/*.sql بالترتيب + seed.sql على قاعدة Postgres فاضية، وبعدين بيشغّل كل test/*.test.sql. بيوقف عند أول خطأ.
# الفرق عن run.sh: مش محتاج تحديث القايمة لما تتضاف migration جديدة (glob مرتّب)، وبيشغّل اختبارات الـ SQL.
# الاستخدام:  DATABASE_URL=postgres://user:pass@localhost:5432/kitabi_test supabase/test/run-migration-tests.sh
# تنبيه: استخدم قاعدة تجريبية فاضية (الـ shim بيعمل أدوار وسكيما auth تقليد لـ Supabase). مش بيتشغّل على قاعدة الإنتاج.
set -euo pipefail
: "${DATABASE_URL:?لازم تحدد DATABASE_URL لقاعدة تجريبية فاضية}"
cd "$(dirname "$0")/.."
run() {
  echo "→ $1"
  local out
  # نمسك الخرج في متغيّر عشان نقرا حالة خروج psql نفسه (مش حالة grep)
  if ! out=$(psql "$DATABASE_URL" -X -q -v ON_ERROR_STOP=1 -f "$1" 2>&1); then
    printf '%s\n' "$out" | grep -v 'NOTICE' >&2 || true
    echo "فشل: $1" >&2
    exit 1
  fi
  printf '%s\n' "$out" | grep -v 'NOTICE' || true
}
run test/00_supabase_shim.sql
for f in migrations/*.sql; do run "$f"; done
run seed.sql
for t in test/*.test.sql; do run "$t"; done
echo "تمام: كل الـ migrations + seed + الاختبارات عدّت."

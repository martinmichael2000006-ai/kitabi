#!/usr/bin/env bash
# قياس أداء الاستعلامات على Postgres عادي (مش Supabase).
#   DATABASE_URL=postgres://user:pass@localhost:5432/kitabi_perf supabase/test/perf/run_perf.sh [مجلد_النتائج]
# لازم قاعدة فاضية (مفيش kitabi_listings) إلا لو PERF_REUSE=1. الـ shim بيعمل أدوار وسكيما auth تقليد لـ Supabase.
#
# الخطوات:
#   1) shim + migrations 0001..0005 + seed.sql + seed_big.sql
#   2) VACUUM ANALYZE ثم EXPLAIN ANALYZE ← before.txt  (من غير 0006)
#   3) migration 0006 ← EXPLAIN ANALYZE ← after.txt
#   4) تشغيل ثاني لـ 0006 و seed.sql و seed_big.sql على نفس القاعدة، ومقارنة عدد الصفوف (idempotency) ← counts_*.txt
# للتأكد من "من الصفر": شغّل السكريبت على قاعدة فاضية جديدة (مرتين على قاعدتين مختلفتين لو عايز).
# الأرقام اللي بتطلع من جهازك هي المرجع. أي رقم في docs/PERFORMANCE.md لازم يتطابق مع before.txt/after.txt بتوعك.
set -euo pipefail
: "${DATABASE_URL:?لازم تحدد DATABASE_URL لقاعدة تجريبية فاضية}"
OUT="${1:-perf-out}"
HERE="$(cd "$(dirname "$0")" && pwd)"
SB="$HERE/../.."
mkdir -p "$OUT"
export PGOPTIONS='-c client_min_messages=warning'
psqlq() { psql "$DATABASE_URL" -X -q -v ON_ERROR_STOP=1 "$@"; }

if [ "${PERF_REUSE:-0}" != "1" ] && [ "$(psqlq -At -c "select to_regclass('public.kitabi_listings') is not null")" = "t" ]; then
  echo "القاعدة مش فاضية (kitabi_listings موجود). استخدم قاعدة جديدة أو PERF_REUSE=1." >&2
  exit 1
fi

counts() {
  psqlq -At -c "
    select 'orders='        || count(*) from kitabi_orders
    union all select 'listings='      || count(*) from kitabi_listings
    union all select 'order_items='   || count(*) from kitabi_order_items
    union all select 'posts='         || count(*) from kitabi_posts
    union all select 'comments='      || count(*) from kitabi_comments
    union all select 'reviews='       || count(*) from kitabi_reviews
    union all select 'reports='       || count(*) from kitabi_reports
    union all select 'users='         || count(*) from auth.users
    union all select 'listings_' || status || '=' || n from (select status, count(*) n from kitabi_listings group by status) s
    union all select 'orders_'   || status || '=' || n from (select status, count(*) n from kitabi_orders   group by status) s
    order by 1"
}

echo "→ shim + migrations 0001..0005 + seed.sql + seed_big.sql"
for f in "$SB"/test/00_supabase_shim.sql "$SB"/migrations/000[1-5]_*.sql "$SB"/seed.sql "$HERE"/seed_big.sql; do
  echo "   $(basename "$f")"
  psqlq -f "$f"
done
echo "→ VACUUM ANALYZE"
for t in kitabi_orders kitabi_listings kitabi_order_items kitabi_posts kitabi_comments kitabi_reviews kitabi_reports; do
  psqlq -c "vacuum analyze $t"
done
counts > "$OUT/counts_first.txt"

echo "→ before (من غير 0006) → $OUT/before.txt"
psqlq -f "$HERE/explain.sql" > "$OUT/before.txt" 2>&1

echo "→ 0006"
psqlq -f "$SB"/migrations/0006_*.sql
psqlq -c "vacuum analyze kitabi_listings"
echo "→ after → $OUT/after.txt"
psqlq -f "$HERE/explain.sql" > "$OUT/after.txt" 2>&1

echo "→ مرة تانية: 0006 + seed.sql + seed_big.sql (idempotency)"
psqlq -f "$SB"/migrations/0006_*.sql
psqlq -f "$SB/seed.sql"
psqlq -f "$HERE/seed_big.sql"
counts > "$OUT/counts_second.txt"
if diff -u "$OUT/counts_first.txt" "$OUT/counts_second.txt" > "$OUT/counts.diff"; then
  echo "تمام: التشغيل التاني ما غيّرش عدد الصفوف."
else
  echo "تحذير: عدد الصفوف اتغيّر بين التشغيلين، شوف $OUT/counts.diff" >&2
  exit 1
fi
echo "الأعداد: $OUT/counts_first.txt · الخطط: $OUT/before.txt و $OUT/after.txt"

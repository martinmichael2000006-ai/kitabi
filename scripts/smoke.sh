#!/usr/bin/env bash
# كتابي: smoke test بعد النشر (أو محليًا). curl بس، من غير jq ولا node.
#
# الاستعمال:
#   FRONT_URL=https://kitabi.pages.dev API_URL=https://kitabi-api.onrender.com scripts/smoke.sh
#   scripts/smoke.sh https://kitabi.pages.dev https://kitabi-api.onrender.com
#
# متغيرات اختيارية:
#   ALLOWED_ORIGIN   الأصل اللي لازم الـ API يسمح بيه في CORS/WebSocket (الافتراضي: أصل FRONT_URL)
#   BAD_ORIGIN       أصل غريب لازم يتمنع (الافتراضي: https://evil.example)
#   WARMUP_TIMEOUT   مهلة أول طلب للـ API بالثواني (الافتراضي 90، لأن Render المجاني ممكن ياخد حوالي دقيقة يصحى)
#   CURL_TIMEOUT     مهلة باقي الطلبات (الافتراضي 20)
#   RL_REQUESTS      عدد طلبات فحص الـ 429 (الافتراضي 80؛ لازم يكون أكبر من RATE_LIMIT_WRITE_MAX، الافتراضي 60)
#   RL_PATH          مسار فحص الـ 429 (الافتراضي /api/v1/__smoke_rl__، POST على مسار مش موجود، مفيش أثر جانبي)
#   SKIP_RATE_LIMIT=1  يتخطّى فحص الـ 429 (بيطبع SKIP مش PASS)
#
# تحذير: فحص الـ 429 بيستهلك حد الكتابة للـ IP بتاعك على الـ API لحد ما نافذة الـ rate limit تخلص
# (الافتراضي 15 دقيقة): أي POST/PUT/PATCH/DELETE من نفس الـ IP هتتردّ 429 لحد ما النافذة تخلص. عشان كده هو آخر فحص.
#
# كود الخروج: 0 = مفيش FAIL · 1 = في FAIL واحد على الأقل · 2 = استعمال غلط

set -u

FRONT_URL="${1:-${FRONT_URL:-}}"
API_URL="${2:-${API_URL:-}}"
WARMUP_TIMEOUT="${WARMUP_TIMEOUT:-90}"
CURL_TIMEOUT="${CURL_TIMEOUT:-20}"
RL_REQUESTS="${RL_REQUESTS:-80}"
RL_PATH="${RL_PATH:-/api/v1/__smoke_rl__}"
BAD_ORIGIN="${BAD_ORIGIN:-https://evil.example}"

usage() {
  echo "الاستعمال: FRONT_URL=<رابط الواجهة> API_URL=<رابط الـ API> $0" >&2
  echo "           أو: $0 <FRONT_URL> <API_URL>" >&2
  exit 2
}

command -v curl >/dev/null 2>&1 || { echo "curl مش موجود" >&2; exit 2; }
[ -n "$FRONT_URL" ] && [ -n "$API_URL" ] || usage
case "$FRONT_URL" in http://*|https://*) ;; *) echo "FRONT_URL لازم يبدأ بـ http:// أو https://" >&2; exit 2 ;; esac
case "$API_URL" in http://*|https://*) ;; *) echo "API_URL لازم يبدأ بـ http:// أو https://" >&2; exit 2 ;; esac
case "$RL_REQUESTS" in ''|*[!0-9]*) echo "RL_REQUESTS لازم يكون رقم" >&2; exit 2 ;; esac

FRONT="${FRONT_URL%/}"
API="${API_URL%/}"
origin_of() { printf '%s' "$1" | sed -E 's#^(https?://[^/?\#]+).*#\1#'; }
FRONT_ORIGIN="$(origin_of "$FRONT")"
API_ORIGIN="$(origin_of "$API")"
ALLOWED_ORIGIN="${ALLOWED_ORIGIN:-$FRONT_ORIGIN}"
API_WS_ORIGIN="$(printf '%s' "$API_ORIGIN" | sed -E 's#^http#ws#')" # https -> wss, http -> ws

TMP="$(mktemp -d 2>/dev/null || mktemp -d -t kitabi-smoke)"
trap 'rm -rf "$TMP"' EXIT
H="$TMP/h"; B="$TMP/b"; E="$TMP/e"
STATUS=000

PASS=0; FAIL=0; SKIP=0
pass() { printf 'PASS  %s\n' "$1"; PASS=$((PASS + 1)); }
fail() { printf 'FAIL  %s\n      -> %s\n' "$1" "$2"; FAIL=$((FAIL + 1)); }
skip() { printf 'SKIP  %s (%s)\n' "$1" "$2"; SKIP=$((SKIP + 1)); }

# req METHOD URL TIMEOUT [curl args...]  ->  $STATUS (000 لو curl فشل) و $H (ترويسات) و $B (الجسم) و $E (خطأ curl)
req() {
  local method="$1" url="$2" t="$3"
  shift 3
  : >"$H"; : >"$B"; : >"$E"
  STATUS="$(curl -sS -X "$method" --connect-timeout 10 --max-time "$t" -D "$H" -o "$B" -w '%{http_code}' "$@" "$url" 2>"$E")" || true
  [ -n "$STATUS" ] || STATUS=000
}
# hdr NAME  ->  قيمة آخر ترويسة بالاسم ده (من غير حساسية لحالة الحروف)
hdr() { grep -i "^$1:" "$H" | tail -1 | sed -E 's/^[^:]*:[[:space:]]*//' | tr -d '\r'; }
curl_err() { tr -d '\r' <"$E" | head -1; }
lower() { printf '%s' "$1" | tr '[:upper:]' '[:lower:]'; }

echo "FRONT_URL = $FRONT"
echo "API_URL   = $API"
echo "ALLOWED_ORIGIN = $ALLOWED_ORIGIN | BAD_ORIGIN = $BAD_ORIGIN"
echo

# ---------------------------------------------------------------- 1) /api/health
# الواجهة: Cloudflare Pages Function (functions/api/health.js)، بتفحص Supabase
req GET "$FRONT/api/health" "$CURL_TIMEOUT"
F_STATUS="$STATUS"; F_CT="$(hdr content-type)"; F_CC="$(hdr cache-control)"; F_BODY="$(cat "$B")"
if [ "$F_STATUS" = 200 ] && printf '%s' "$F_BODY" | grep -q '"status":"ok"'; then
  pass "front: GET /api/health = 200 و status=ok"
else
  fail "front: GET /api/health = 200 و status=ok" "جالي $F_STATUS $(curl_err) | $(printf '%s' "$F_BODY" | head -c 200) (503 = Supabase مش متاح، شوف checks.supabase.error)"
fi

# الـ API: Express على Render. أول طلب بمهلة طويلة عشان cold start
T0="$(date +%s)"
req GET "$API/api/health" "$WARMUP_TIMEOUT"
A_STATUS="$STATUS"; A_CT="$(hdr content-type)"; A_CC="$(hdr cache-control)"; A_BODY="$(cat "$B")"
A_SECS=$(( $(date +%s) - T0 ))
if [ "$A_STATUS" = 200 ] && printf '%s' "$A_BODY" | grep -q '"status":"ok"'; then
  pass "api: GET /api/health = 200 و status=ok (أول رد بعد ${A_SECS}ث)"
else
  fail "api: GET /api/health = 200 و status=ok" "جالي $A_STATUS $(curl_err) | $(printf '%s' "$A_BODY" | head -c 200)"
fi

# التناسق بين الاتنين: نفس الشكل الأساسي، JSON، من غير كاش
CONS=""
health_shape() { # الاسم content-type cache-control body
  case "$(lower "$2")" in application/json*) ;; *) CONS="$CONS [$1 content-type='$2']" ;; esac
  case "$(lower "$3")" in *no-store*) ;; *) CONS="$CONS [$1 cache-control='$3']" ;; esac
  printf '%s' "$4" | grep -q '"status"' || CONS="$CONS [$1 مفيش status]"
  printf '%s' "$4" | grep -q '"timestamp"' || CONS="$CONS [$1 مفيش timestamp]"
}
health_shape front "$F_CT" "$F_CC" "$F_BODY"
health_shape api "$A_CT" "$A_CC" "$A_BODY"
if [ -z "$CONS" ]; then
  pass "health: الاتنين JSON + no-store + status + timestamp"
else
  fail "health: الاتنين JSON + no-store + status + timestamp" "$CONS"
fi

# ---------------------------------------------------------------- 2) CORS preflight على الـ API
PF_URL="$API/api/v1/listings"
req OPTIONS "$PF_URL" "$CURL_TIMEOUT" -H "Origin: $ALLOWED_ORIGIN" -H 'Access-Control-Request-Method: POST' -H 'Access-Control-Request-Headers: authorization,content-type'
ACAO="$(hdr access-control-allow-origin)"; ACAH="$(lower "$(hdr access-control-allow-headers)")"
case "$STATUS" in 2??) OKSTATUS=1 ;; *) OKSTATUS=0 ;; esac
if [ "$OKSTATUS" = 1 ] && [ "$ACAO" = "$ALLOWED_ORIGIN" ] && printf '%s' "$ACAH" | grep -q authorization; then
  pass "cors: preflight من origin مسموح ($ALLOWED_ORIGIN) بيرجّع ACAO + Authorization"
else
  fail "cors: preflight من origin مسموح ($ALLOWED_ORIGIN) بيرجّع ACAO + Authorization" "status=$STATUS ACAO='$ACAO' ACAH='$ACAH'. ضيف $ALLOWED_ORIGIN في CORS_ORIGINS على Render (أصل بس، من غير / ولا مسار)"
fi

req OPTIONS "$PF_URL" "$CURL_TIMEOUT" -H "Origin: $BAD_ORIGIN" -H 'Access-Control-Request-Method: POST' -H 'Access-Control-Request-Headers: authorization,content-type'
ACAO="$(hdr access-control-allow-origin)"
if [ "$STATUS" != 000 ] && [ -z "$ACAO" ]; then
  pass "cors: preflight من origin غريب ($BAD_ORIGIN) من غير Access-Control-Allow-Origin"
else
  fail "cors: preflight من origin غريب ($BAD_ORIGIN) من غير Access-Control-Allow-Origin" "status=$STATUS ACAO='$ACAO' $(curl_err)"
fi

# ---------------------------------------------------------------- 3) ترويسات الأمان
# الواجهة: على الصفحة الرئيسية (static). _headers مبيتطبّقش على ردود Pages Functions، فمش هنفحصها على /api/health
req GET "$FRONT/" "$CURL_TIMEOUT"
F_CSP="$(hdr content-security-policy)"; F_HSTS="$(hdr strict-transport-security)"; F_NOSNIFF="$(lower "$(hdr x-content-type-options)")"
F_HTML="$(cat "$B")"; F_ROOT_STATUS="$STATUS"
if [ "$F_ROOT_STATUS" != 200 ]; then
  fail "front: GET / = 200 (لازم عشان نفحص الترويسات)" "جالي $F_ROOT_STATUS $(curl_err)"
fi

# API: على /api/health (helmet على كل الردود)
req GET "$API/api/health" "$CURL_TIMEOUT"
A_CSP="$(hdr content-security-policy)"; A_HSTS="$(hdr strict-transport-security)"; A_NOSNIFF="$(lower "$(hdr x-content-type-options)")"

hsts_ok() { # max-age >= سنة
  local v; v="$(printf '%s' "$1" | sed -nE 's/.*[Mm]ax-[Aa]ge=([0-9]+).*/\1/p')"
  [ -n "$v" ] && [ "$v" -ge 31536000 ]
}
check_headers() { # الاسم CSP HSTS NOSNIFF
  local who="$1" csp="$2" hsts="$3" ns="$4"
  if printf '%s' "$csp" | grep -qi "default-src"; then pass "$who: Content-Security-Policy موجودة (فيها default-src)"
  else fail "$who: Content-Security-Policy موجودة (فيها default-src)" "قيمة='$csp'"; fi
  if hsts_ok "$hsts"; then pass "$who: Strict-Transport-Security بـ max-age >= سنة"
  else fail "$who: Strict-Transport-Security بـ max-age >= سنة" "قيمة='$hsts'"; fi
  if [ "$ns" = nosniff ]; then pass "$who: X-Content-Type-Options: nosniff"
  else fail "$who: X-Content-Type-Options: nosniff" "قيمة='$ns'"; fi
}
if [ "$F_ROOT_STATUS" = 200 ]; then check_headers "front /" "$F_CSP" "$F_HSTS" "$F_NOSNIFF"; fi
check_headers "api /api/health" "$A_CSP" "$A_HSTS" "$A_NOSNIFF"

# connect-src لازم يفيه أصل الـ API (https و wss). بيتفحص في ترويسة _headers وفي <meta> بتاع index.html لأن المتصفح بيطبّق الاتنين مع بعض.
connect_src_of() { printf '%s' "$1" | tr ';' '\n' | sed -E 's/^[[:space:]]+//' | grep -i '^connect-src' | head -1; }
check_connect_src() { # الاسم النص
  local who="$1" cs; cs="$(connect_src_of "$2")"
  if [ -z "$cs" ]; then fail "$who: connect-src فيها $API_ORIGIN و $API_WS_ORIGIN" "مفيش connect-src (أو مفيش CSP هنا)"; return; fi
  local miss=""
  printf '%s' "$cs" | tr ' ' '\n' | grep -qxF "$API_ORIGIN" || miss="$miss $API_ORIGIN"
  printf '%s' "$cs" | tr ' ' '\n' | grep -qxF "$API_WS_ORIGIN" || miss="$miss $API_WS_ORIGIN"
  if [ -z "$miss" ]; then pass "$who: connect-src فيها $API_ORIGIN و $API_WS_ORIGIN"
  else fail "$who: connect-src فيها $API_ORIGIN و $API_WS_ORIGIN" "ناقص:$miss | الموجود: $cs"; fi
}
if [ "$F_ROOT_STATUS" = 200 ]; then
  check_connect_src "front _headers" "$F_CSP"
  META_CSP="$(printf '%s' "$F_HTML" | tr '\n' ' ' | sed -nE 's/.*http-equiv="Content-Security-Policy"[[:space:]]+content="([^"]*)".*/\1/p')"
  if [ -n "$META_CSP" ]; then check_connect_src "front index.html <meta> CSP" "$META_CSP"
  else skip "front index.html <meta> CSP" "مفيش meta CSP في / (مش لازم يكون موجود)"; fi
fi

# ---------------------------------------------------------------- 4) WebSocket handshake
ws_probe() { # ORIGIN  ->  بيرجّع كود HTTP من أول سطر في الرد
  local key; key="$(head -c 16 /dev/urandom | base64)"
  : >"$H"
  curl -sS --http1.1 --connect-timeout 10 --max-time 4 -D "$H" -o /dev/null \
    -H 'Connection: Upgrade' -H 'Upgrade: websocket' -H 'Sec-WebSocket-Version: 13' \
    -H "Sec-WebSocket-Key: $key" -H "Origin: $1" "$API/ws" 2>"$E"
  head -1 "$H" | tr -d '\r' | awk '{print $2}'
}
WS_BAD="$(ws_probe "$BAD_ORIGIN")"
WS_OK="$(ws_probe "$ALLOWED_ORIGIN")"
if [ "$WS_OK" = 101 ]; then
  pass "ws: handshake من origin مسموح ($ALLOWED_ORIGIN) = 101 (شاهد إن المسار /ws شغّال)"
else
  fail "ws: handshake من origin مسموح ($ALLOWED_ORIGIN) = 101" "جالي '${WS_OK:-لا رد}' $(curl_err)"
fi
if [ "$WS_BAD" = 403 ]; then
  pass "ws: handshake من origin غلط ($BAD_ORIGIN) اتقفل بـ 403"
elif [ "$WS_BAD" = 101 ]; then
  fail "ws: handshake من origin غلط ($BAD_ORIGIN) اتقفل بـ 403" "السيرفر قبل الاتصال (101)! تحقق من allowedOrigins/CORS_ORIGINS"
else
  fail "ws: handshake من origin غلط ($BAD_ORIGIN) اتقفل بـ 403" "جالي '${WS_BAD:-لا رد}' والمتوقّع 403 بالظبط"
fi

# ---------------------------------------------------------------- 5) rate limit (آخر فحص)
if [ "${SKIP_RATE_LIMIT:-0}" = 1 ]; then
  skip "rate limit: 429 بعد تجاوز حد الكتابة" "SKIP_RATE_LIMIT=1"
else
  # curl واحد بعدة URLs (اتصال واحد = أسرع). -o لازم يتكرر لكل URL، وإلا الأجسام بتتطبع في stdout
  URLS=(); i=0
  while [ "$i" -lt "$RL_REQUESTS" ]; do URLS+=(-o /dev/null "$API$RL_PATH"); i=$((i + 1)); done
  CODES="$(curl -sS -X POST --connect-timeout 10 --max-time $((CURL_TIMEOUT * 4)) -w '%{http_code}\n' "${URLS[@]}" 2>"$E")"
  FIRST429="$(printf '%s\n' "$CODES" | grep -n '^429$' | head -1 | cut -d: -f1)"
  if [ -z "$FIRST429" ]; then
    DIST="$(printf '%s\n' "$CODES" | sort | uniq -c | tr '\n' ' ')"
    fail "rate limit: 429 بعد تجاوز حد الكتابة" "$RL_REQUESTS طلب POST من غير ولا 429 (الأكواد: $DIST) $(curl_err). RATE_LIMIT_WRITE_MAX أكبر من $RL_REQUESTS؟ أو الـ limiter مش شغّال؟"
  else
    req POST "$API$RL_PATH" "$CURL_TIMEOUT"
    if [ "$STATUS" = 429 ] && grep -q 'RATE_LIMITED' "$B"; then
      pass "rate limit: 429 + RATE_LIMITED بعد $((FIRST429 - 1)) طلب ناجح من $RL_REQUESTS"
    else
      fail "rate limit: 429 + RATE_LIMITED" "اتشاف 429 في الطلب رقم $FIRST429 لكن الرد التالي كان $STATUS | $(head -c 200 "$B")"
    fi
  fi
fi

echo
echo "الخلاصة: PASS=$PASS FAIL=$FAIL SKIP=$SKIP"
[ "$FAIL" -eq 0 ] || exit 1
exit 0

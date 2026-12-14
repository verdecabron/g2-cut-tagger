#!/bin/zsh
# 루프 한 바퀴가 끝난 뒤 그 바퀴의 변경을 Claude(API 키, Max 크레딧)에게 읽기 전용으로 검토시킨다.
# 사용: tools/claude-review.sh <루프 번호>   → ralph/reviews/loop-<N>.md 에 결과, 첫 줄은 "판정: PASS" 또는 "판정: FIX".
# 키는 app/.env.local 의 ANTHROPIC_API_KEY 만 읽고 어디에도 찍지 않는다. loop.sh 가 Codex 샌드박스 밖에서 부른다.
set -uo pipefail
cd "$(dirname "$0")/.."
N=${1:-0}
KEY=$(grep -E '^ANTHROPIC_API_KEY=' app/.env.local 2>/dev/null | cut -d= -f2- | tr -d '"'"'")
[[ -n "$KEY" ]] || { echo "판정: SKIP (app/.env.local 에 키 없음)"; exit 0; }
mkdir -p ralph/reviews
OUT=ralph/reviews/loop-$N.md
ITEM=$(grep -E '^\| \[x\] \| [0-9]+[a-z]?\.' ralph/fix_plan.md | tail -1 | cut -c1-1500)   # 파일 순서상 마지막 [x] = 이번 루프가 끝낸 항목
[[ -n "$ITEM" ]] || ITEM="(아직 [x] 항목 없음. 첫 루프이거나 항목을 못 끝냄. decisions.md 마지막 줄: $(tail -1 ralph/decisions.md 2>/dev/null | cut -c1-300))"
GOOD=$(sed -n '/^## 2/,/^## 3/p' ralph/GOOD.md | head -60)
DIFF=$( { git diff -- . ':(exclude)ralph/loop.log' ':(exclude)app/dist'; git ls-files --others --exclude-standard -- app tools rehearsal | grep -v -E 'loop.log|node_modules|dist/' | head -40 | while read -r f; do echo "=== 새 파일 $f"; head -c 12000 "$f"; echo; done; } | head -c 180000 )
# 테스트는 샌드박스 밖에서 검토자가 직접 돌린다. Codex가 적은 결과가 아니라 이 출력이 "끝났다"의 증거다.
TESTLOG=ralph/reviews/test-$N.log
(cd app && gtimeout 180 npm test > "../$TESTLOG" 2>&1); TESTRC=$?
TEST=$( { grep -E "^not ok|✖" "$TESTLOG" | head -15; echo "..."; tail -25 "$TESTLOG"; } )
GOODOUT=$(gtimeout 300 node tools/check-good.mjs 2>&1 | tail -12)   # GOOD.md 자동 점검. npm test 를 한 번 더 돌리지만 1초짜리다
PROMPT="너는 컷 태거 랄프 루프의 교차 검토자다. 아래는 fix_plan 항목 하나, 검토자가 방금 직접 돌린 npm test 출력, 이번 루프가 바꾼 코드다. 테스트 출력에 fail이 1 이상이거나 종료 코드가 0이 아니면 무조건 FIX이고 첫 지적은 실패한 테스트다. 사양(fix_plan 맨 위 확정 사양: 제스처 CLICK=PICK, SCROLL_TOP=POINT, SCROLL_BOTTOM=TAKE, t0=첫 TAKE sentMs, 59.94fps 내림, 표시 장면과 기록 장면 분리, 릴레이가 앱 서빙, 산출물 다섯)과 어긋나는 곳, 테스트가 실제 동작을 못 잡는 곳, 데모에서 터질 실패 경로만 찾아라. 코드 전체를 다시 쓰지 말고 한국어 습니다체로 10줄 안에 답한다. 첫 줄은 반드시 '판정: PASS' 또는 '판정: FIX' 다. FIX 면 고칠 곳을 파일:함수 로 짚고 왜 데모가 깨지는지 한 문장씩 쓴다.

[항목]
$ITEM

[npm test 출력, 종료 코드 $TESTRC]
$TEST

[check-good 자동 점검 출력. FAIL 줄이 있으면 FIX 다]
$GOODOUT

[좋은 결과 기준, ralph/GOOD.md 2절. 이 항목에 해당하는 줄이 있으면 그 기준으로 본다]
$GOOD

[확정 사양]
$(sed -n '/## 확정 사양/,/^## /p' ralph/fix_plan.md | head -40)

[변경]
$DIFF"
RAW=ralph/reviews/loop-$N.json
env -u ANTHROPIC_AUTH_TOKEN -u ANTHROPIC_BASE_URL -u CLAUDE_CODE_USE_BEDROCK -u CLAUDE_CODE_USE_VERTEX -u CLAUDE_CODE_USE_FOUNDRY \
  ANTHROPIC_API_KEY="$KEY" gtimeout 240 /opt/homebrew/bin/claude --bare --strict-mcp-config --tools '' --print --model claude-sonnet-5-5 --output-format json "$PROMPT" > "$RAW" 2>/dev/null
rc=$?
# json 에서 본문을 꺼내 .md 로, 사용량은 ralph/usage.jsonl 에 한 줄(패널이 읽는다). 키는 어디에도 쓰지 않는다.
python3 -I - "$RAW" "$OUT" "$N" <<'PY'
import json,sys,datetime
raw,out,n=sys.argv[1:4]
try:
    d=json.load(open(raw,encoding='utf-8'))
    text=d.get('result') or ''
    u=d.get('usage') or {}
    rec={"ts":datetime.datetime.now().astimezone().isoformat(timespec='seconds'),"who":"review","loop":int(n),"model":"claude-sonnet-5-5",
         "in":u.get('input_tokens',0),"out":u.get('output_tokens',0),"cache_read":u.get('cache_read_input_tokens',0),
         "cache_write":u.get('cache_creation_input_tokens',0),"usd":d.get('total_cost_usd')}
    open('ralph/usage.jsonl','a',encoding='utf-8').write(json.dumps(rec,ensure_ascii=False)+'\n')
except Exception as e:
    text=''
open(out,'w',encoding='utf-8').write(text)
PY
rm -f "$RAW"
if [[ $rc -ne 0 || ! -s "$OUT" ]]; then echo "판정: SKIP (claude 호출 실패 exit $rc)" > "$OUT"; fi
# 테스트나 check-good 이 깨졌는데 검토자가 FIX 를 안 냈으면 점검이 이긴다.
GOODFAIL=$(printf "%s" "$GOODOUT" | grep -c "^FAIL")
if [[ $TESTRC -ne 0 || $GOODFAIL -gt 0 ]] && ! head -1 "$OUT" | grep -q FIX; then
  { echo "판정: FIX (npm test 종료 코드 $TESTRC, check-good FAIL $GOODFAIL 줄, 출력은 $TESTLOG)"; tail -n +2 "$OUT"; } > "$OUT.tmp" && mv "$OUT.tmp" "$OUT"
fi
head -1 "$OUT"

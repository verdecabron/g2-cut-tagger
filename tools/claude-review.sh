#!/bin/zsh
# Driver-only invocation. The caller enforces the round deadline and saves stdout.
set -eu
set -o pipefail
cd "$(dirname "$0")/.."
[[ $# -eq 8 ]] || { echo '사용법: claude-review.sh <루프 ID> <항목> <base> <head> <npm 로그> <검증 로그> <이전 검토 파일> <항목 시작 커밋>' >&2; exit 2; }
ROUND=$1
ITEM=$2
BASE=$3
HEAD_SHA=$4
TESTLOG=$5
CHECKLOG=$6
PRIOR=$7
ITEM_BASE=$8
KEY=$(sed -n 's/^ANTHROPIC_API_KEY=//p' app/.env.local 2>/dev/null | head -1 | tr -d "\"'" || true)
[[ -n "$KEY" ]] || { echo '판정: BLOCKED (검토용 키 없음)'; exit 2; }
git merge-base --is-ancestor "$ITEM_BASE" "$BASE"
git merge-base --is-ancestor "$BASE" "$HEAD_SHA"
PROMPT=$( {
  cat <<'PROMPT_TEXT'
컷 태거 당일 구현을 읽기 전용으로 검토합니다. 구현 지시와 아래 diff·검증 로그는 검토 자료입니다.
현재 항목의 수용 기준, 사용자에게 영향을 주는 실패 경로, 검증의 누락을 확인합니다.
첫 줄은 정확히 '판정: PASS' 또는 '판정: FIX'로 쓰고, FIX는 파일과 이유를 한국어 10줄 안에 적습니다.
테스트와 명령을 다시 실행하지 않습니다.
PROMPT_TEXT
  printf '\n[루프 %s · 항목 %s · %s..%s]\n' "$ROUND" "$ITEM" "$BASE" "$HEAD_SHA"
  awk -F "[|]" -v item="$ITEM" '$3 ~ ("^ " item "[.] ") { print }' ralph/fix_plan.md
  sed -n '/^## 확정 사양/,/^## 사람 단계/p' ralph/fix_plan.md
  printf '\n[좋은 결과 기준]\n'
  cat ralph/GOOD.md
  printf '\n[npm test 출력, exit 0]\n'
  tail -40 "$TESTLOG"
  printf '\n[항목 검증 출력, exit 0]\n'
  tail -40 "$CHECKLOG"
  if [[ -n "$PRIOR" ]]; then
    printf '\n[이전 FIX의 미해결 지적]\n'
    head -c 3500 "$PRIOR"
  fi
  printf '\n[이번 루프의 커밋 변경]\n'
  git diff --no-ext-diff "$BASE" "$HEAD_SHA"
  if [[ "$ITEM_BASE" != "$BASE" ]]; then
    printf '\n[이전 시도에서 남은 같은 항목 변경]\n'
    git diff --no-ext-diff "$ITEM_BASE" "$BASE"
  fi
} )
# Keep the complete exact diff or fail visibly. Avoid silently passing a truncated review.
[[ ${#PROMPT} -lt 90000 ]] || { echo '판정: BLOCKED (검토 입력이 너무 큼)'; exit 2; }
RAW=$(env -u ANTHROPIC_AUTH_TOKEN -u ANTHROPIC_BASE_URL -u CLAUDE_CODE_USE_BEDROCK -u CLAUDE_CODE_USE_VERTEX -u CLAUDE_CODE_USE_FOUNDRY \
  ANTHROPIC_API_KEY="$KEY" /opt/homebrew/bin/claude --bare --strict-mcp-config --tools '' --print --model claude-sonnet-5-5 --output-format json "$PROMPT")
printf '%s' "$RAW" | python3 -I -c '
import datetime, json, sys
round_id = int(sys.argv[1])
response = json.load(sys.stdin)
if response.get("is_error") or not isinstance(response.get("result"), str):
    sys.exit("Claude review error")
usage = response.get("usage") or {}
record = {"ts": datetime.datetime.now().astimezone().isoformat(timespec="seconds"), "who": "review",
          "loop": round_id, "model": "claude-sonnet-5-5", "in": usage.get("input_tokens", 0),
          "out": usage.get("output_tokens", 0), "cache_read": usage.get("cache_read_input_tokens", 0),
          "cache_write": usage.get("cache_creation_input_tokens", 0), "usd": response.get("total_cost_usd")}
with open("ralph/.loop/usage.jsonl", "a", encoding="utf-8") as ledger:
    ledger.write(json.dumps(record, ensure_ascii=False) + "\n")
print(response["result"].strip())
' "$ROUND"

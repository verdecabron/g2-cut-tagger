#!/bin/zsh
# 컷 태거 랄프 루프. 한 바퀴 상한 25분(gtimeout). network_access=true 가 없으면 Codex 샌드박스가 localhost 까지 막아 릴레이 테스트가 실패한다(12/14 실측). 사용: ralph/loop.sh [최대 반복 수, 기본 40]
# 멈추기: touch ralph/STOP (하던 항목만 마무리하고 끝남). 계획이 다 끝나면 ralph/DONE 이 생긴다.
set -u
cd "$(dirname "$0")/.."
MAX=${1:-40}
LOG=ralph/loop.log
rm -f ralph/DONE
echo "$(date '+%H:%M:%S') 루프 시작, 최대 ${MAX}회" | tee -a "$LOG"
for ((i=1; i<=MAX; i++)); do
  if [[ -f ralph/DONE ]]; then echo "$(date '+%H:%M:%S') 계획 완료" | tee -a "$LOG"; break; fi
  if [[ -f ralph/STOP ]]; then echo "$(date '+%H:%M:%S') STOP 파일, 종료" | tee -a "$LOG"; break; fi
  echo "$(date '+%H:%M:%S') 루프 $i" | tee -a "$LOG"
  prev=$((i-1))
  { printf '지금은 루프 %d 이다.\n\n' "$i"
    if [[ -f ralph/reviews/loop-$prev.md ]]; then
      printf '## 지난 루프의 Claude 검토 (ralph/reviews/loop-%d.md)\n\n' "$prev"; cat "ralph/reviews/loop-$prev.md"; printf '\n\n'
    fi
    cat ralph/PROMPT.md; } \
    | gtimeout 1500 codex exec -s workspace-write -c approval_policy=never -c sandbox_workspace_write.network_access=true -c model_reasoning_effort=medium - \
    >> "$LOG" 2>&1
  rc=$?
  # 샌드박스 밖에서 Claude 교차 검토. 키는 app/.env.local 에서만 읽고 결과는 ralph/reviews/loop-N.md
  echo "$(date '+%H:%M:%S') 루프 $i Claude 검토: $(tools/claude-review.sh "$i" 2>/dev/null)" | tee -a "$LOG"
  # 바퀴마다 커밋·푸시. 검토자가 다음 바퀴에 그 바퀴 변경만 보고, 상황판(Vercel)이 푸시로 갱신된다. 실패해도 루프는 계속.
  git add -A -- . ':!ralph/loop.log' ':!app/dist' ':!out' >/dev/null 2>&1
  git -c user.name=ralph-loop -c user.email=ralph-loop@local commit -q -m "루프 $i: $(grep -E '^\| \[x\]' ralph/fix_plan.md | tail -1 | cut -d'|' -f3 | cut -c1-60)" >/dev/null 2>&1 && gtimeout 60 git push -q origin HEAD >/dev/null 2>&1 \
    && echo "$(date '+%H:%M:%S') 루프 $i 커밋·푸시" | tee -a "$LOG" || echo "$(date '+%H:%M:%S') 루프 $i 커밋 없음 또는 푸시 실패" | tee -a "$LOG"
  if [[ $rc -eq 124 ]]; then echo "$(date '+%H:%M:%S') 루프 $i 25분 상한으로 중단, 다음 루프가 decisions.md를 읽음" | tee -a "$LOG"; fi
  echo "$(date '+%H:%M:%S') 루프 $i 끝 (exit $rc)" | tee -a "$LOG"
  sleep 5
done
echo "$(date '+%H:%M:%S') 루프 종료" | tee -a "$LOG"

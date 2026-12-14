#!/bin/zsh
# 컷 태거 랄프 루프. 한 바퀴 상한 25분(gtimeout). 사용: ralph/loop.sh [최대 반복 수, 기본 40]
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
  { printf '지금은 루프 %d 이다.\n\n' "$i"; cat ralph/PROMPT.md; } \
    | gtimeout 1500 codex exec -s workspace-write -c approval_policy=never -c model_reasoning_effort=medium - \
    >> "$LOG" 2>&1
  rc=$?
  if [[ $rc -eq 124 ]]; then echo "$(date '+%H:%M:%S') 루프 $i 25분 상한으로 중단, 다음 루프가 decisions.md를 읽음" | tee -a "$LOG"; fi
  echo "$(date '+%H:%M:%S') 루프 $i 끝 (exit $rc)" | tee -a "$LOG"
  sleep 5
done
echo "$(date '+%H:%M:%S') 루프 종료" | tee -a "$LOG"

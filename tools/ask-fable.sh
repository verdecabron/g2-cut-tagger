#!/bin/zsh
# Codex 세션에서 Fable 의 판단만 빌릴 때 쓴다. 파일은 읽기만 하고 고치지 않는다.
# 전제: 이 맥 터미널에서 한 번 `claude login` 을 해 두어야 한다(구독 로그인, API 크레딧을 쓰지 않음).
# 사용: tools/ask-fable.sh "질문" [추가 인자]   또는   cat 파일 | tools/ask-fable.sh "이 파일을 보고 ..."
set -euo pipefail
cd "$(dirname "$0")/.."
exec claude -p --model claude-fable-5-1 --effort high --output-format text \
  --allowedTools "Read,Grep,Glob" \
  --append-system-prompt "너는 설계·판단 자문이다. 파일을 수정하지 말고 결론과 근거만 한국어로 짧게 답한다. 코드는 요청받을 때만 쓴다." \
  "$@"

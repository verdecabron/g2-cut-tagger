#!/bin/zsh
# 리허설 화면 녹화. 기본 45초, 소리 없음. 결과는 rehearsal/video/clips/rehearsal-HHMMSS.mov
# 사용: rehearsal/video/record.sh [초]
cd "$(dirname "$0")" && mkdir -p clips
out="clips/rehearsal-$(date +%H%M%S).mov"
echo "녹화 시작 ${1:-45}초 → $out"
screencapture -v -V "${1:-45}" -x "$out" && echo "녹화 끝 $out"

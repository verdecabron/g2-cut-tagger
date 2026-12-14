# ralph 폴더: 12/15 당일 루프

| 파일 | 역할 |
| --- | --- |
| `PROMPT.md` | 매 루프 Codex에 넣는 첫 프롬프트. 심사 때 "첫 프롬프트"로 보여 주는 파일입니다 |
| `fix_plan.md` | 위에서부터 한 루프에 하나씩 처리하는 계획. 사람 단계와 에이전트 단계가 나뉩니다 |
| `decisions.md` | 에이전트가 혼자 정한 것과 막힌 것. 사람은 13:30에 이것만 읽습니다 |
| `changelog.md` | 루프마다 바꾼 파일. 제출 설명문의 "새로 만든 부분" 근거 |
| `loop.sh` | `codex exec`를 반복 실행하는 셸 루프. 한 바퀴 25분 상한(gtimeout), `ralph/STOP`으로 멈춥니다 |

## 당일 순서

| 시각 | 사람이 할 일 |
| --- | --- |
| 10:30~11:20 | `fix_plan.md`의 사람 단계 다섯 가지. 실물 G2와 제스처 셋 확인, 無뚝뚝 백업 커밋, 핫스팟 IP 기록, 코치 확인, 루프 시작 |
| 11:30~13:30 | 노트북에 손대지 않습니다. 루프가 1~4번(안경 웹앱, 릴레이 서버, 시뮬레이터 종단 재생, 음성 장면 추적과 용어 감지)을 돕니다. 한 바퀴는 25분 상한이라 한 항목에 갇히지 않습니다 |
| 13:30 | `ralph/decisions.md`와 `loop.log` 끝부분을 읽고, 막힌 항목이 있으면 `fix_plan.md`를 고쳐 다시 시작합니다 |
| 13:45 | Premiere에서 markers.csv 가져오기 1회 확인 |
| 14:30 | `touch ralph/STOP`. 데모 재생(5번)과 설명문(6번) 결과를 확인하고 실물 또는 시뮬레이터에서 한 번 돌립니다 |
| 15:00~15:30 | ralphthon.org/physical/submit 에 설명문, 포스터, 링크를 넣어 제출합니다 |

## 시작 명령

```bash
cd ~/samdu34/g2-hackathon && caffeinate -dims ralph/loop.sh
```

다른 터미널에서 진행을 볼 때는 `tail -f ralph/loop.log`입니다. Codex 로그인과 사용량, 리셋권은 체크인 전에 확인합니다(`docs/04-ralphthon.md` 준비물).

## 사용량 기록

`ralph/usage.jsonl`에 Claude API 호출 한 건이 한 줄입니다(`tools/claude-review.sh`와 4b 용어 풀이가 적습니다). Claude Code 옆 패널(`/g2-usage`)이 30초마다 이 파일과 `loop.log`를 읽어 남은 크레딧과 Codex 루프 토큰을 보여 줍니다. 기준 잔액은 12/14 19:20 실측 97.05달러입니다.

## 상황판
`node tools/build-status.mjs`가 `ralph/`의 파일들을 읽어 `status/index.html`을 만든다. Vercel(개인, verdecabron)이 푸시마다 빌드한다. `loop.sh`가 바퀴 끝에 커밋·푸시하므로 루프 중에도 갱신된다. 역할 셋(Codex 구현, Claude 검토, 사람 바깥 루프)이 지금 무엇을 하는지, 항목 몇 개가 끝났는지, 검토 판정과 비용, decisions·IMPOSSIBLE을 보여 준다.
- 상황판 URL: https://g2-cut-tagger-status.vercel.app (개인 Vercel, 12/14 밤 연결. main 푸시마다 빌드, 비공개 아님)

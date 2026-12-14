# 애디 오스마니의 루프 규칙으로 본 우리 랄프 루프

작성 2026-12-14(월) 밤. 읽은 글은 셋입니다. 「Loop Engineering」(Elevate, 6/8), 「Own the Outer Loop」(7/15, AI Engineer World's Fair 기조연설 원고), 「Practical Loop Engineering」(8/14). 전부 올해 글이고 우리가 내일 돌릴 `ralph/loop.sh`와 같은 주제입니다. 그의 문장은 짧게만 인용합니다.

## 1. 그가 말하는 루프의 뼈대

- 루프는 "define a goal, act, evaluate against a strong check, and feed the result back"입니다. 끝났다는 판정은 모델의 말이 아니라 "an independent check"가 내립니다.
- 목표 문장에는 세 가지가 들어갑니다. 측정 가능한 조건, 증거를 내는 도구 이름, 그리고 상한. 그의 예시는 "Lighthouse 92 이상, CLI 출력 기준, 두 바퀴 연속 개선 없으면 중단, 10바퀴 상한"입니다.
- 가장 쓸모 있는 구조는 만든 쪽과 검사하는 쪽을 가르는 것입니다. "The model that wrote the code is way too nice grading its own homework."
- 상태는 대화 밖 파일에 둡니다. "The agent forgets, the repo doesn't." "The state file is the spine of the whole thing."
- 사람은 안쪽 루프에서 빠지되 바깥 루프를 가집니다. 네 가지입니다. 제약(무엇을 지키게 할지), 표본(얼마나 읽을지), 감사(어떤 증거를 남길지), 소유(어디까지 내 이름으로 책임질지). "The model may write the line, but the Verdict is mine."
- 완전히 맡길 일은 멈춤 조건과 제약이 분명한 일입니다. 보안·외부 시스템 접근·취향이 드는 일은 가까이서 봅니다. "keep going until this UI design is good" 같은 목표는 루프에 넣지 않습니다.
- 경고한 실패는 이렇습니다. 같은 명령을 세 번 똑같이 반복하는 루프, 수정이 됐다는 이유만으로 끝났다고 하는 것, 연구만 읽고 구현을 안 읽은 채 밀어 넣는 것("I delegated the task, but I was close to delegating the judgment as well"), 그리고 "A loop running unattended is also a loop making mistakes unattended."

## 2. 우리 루프와 대조

| 그의 규칙 | 우리 상태 | 판정 |
|---|---|---|
| 만든 쪽과 검사하는 쪽을 나눈다 | Codex가 만들고 Claude(claude-sonnet-5-5, 읽기 전용, 도구 없음)가 바퀴마다 diff를 검토해 PASS/FIX를 냅니다. 모델도 회사도 다릅니다. | 맞음 |
| 끝났다는 판정은 독립된 검사가 내린다 | 체크박스 `[x]`는 Codex가 스스로 바꿉니다. Claude의 FIX는 다음 바퀴에 지시문으로 붙을 뿐 항목을 되돌리지 못합니다. `npm test`도 Codex가 돌리고 Codex가 결과를 적습니다. 검토자는 테스트 출력을 보지 않습니다. | 비어 있음 |
| 측정 가능한 조건과 도구 이름 | 항목마다 "끝났다는 증거" 칸이 있고 테스트 파일과 `--verify` 명령이 적혀 있습니다. 1번은 `demo/galloa-events.json` 사건 8건 재생입니다. | 맞음 |
| 바퀴 상한 | 최대 40바퀴, 한 바퀴 25분(`gtimeout 1500`). | 맞음 |
| 개선 없으면 중단 | 없습니다. 같은 항목에서 막힌 채 25분짜리 바퀴를 계속 돌 수 있습니다. 12/14 실측은 한 바퀴 3분 31초였으니 막히면 40바퀴가 몇 시간을 먹습니다. | 비어 있음 |
| 상태 파일이 대화 밖에 있다 | `fix_plan.md`(무엇이 끝났나), `decisions.md`(왜 그렇게 했나), `changelog.md`(무엇을 바꿨나), `reviews/loop-N.md`(검토), `usage.jsonl`(비용). | 맞음 |
| 감사 증거 | 위 다섯 파일과 `loop.log`. 바퀴마다 커밋은 하지 않습니다(PROMPT.md에 git 지시가 없습니다). 되돌릴 단위가 없습니다. | 반쯤 |
| 사람의 판정이 출하 전에 있다 | 13:30 점검, 14:30 STOP, 제출은 사람이 합니다. 자동 머지나 자동 제출은 없습니다. | 맞음 |
| 얼마나 읽을지 정해 둔다 | 13:30에 "`decisions.md`와 `loop.log` 끝부분"만 읽게 되어 있습니다. 그는 숫자를 주지 않지만 "unless you read what the loop made"라고 합니다. 구현 자체를 안 읽는 계획입니다. | 비어 있음 |
| 민감한 일은 가까이서 본다 | 릴레이가 `0.0.0.0:5173`에 열리고 샌드박스에 `network_access=true`를 줬습니다. 4b·8번은 API 키를 읽습니다. 이 셋은 그가 말한 "시스템 접근"에 해당합니다. | 반쯤 |
| 취향이 드는 일은 루프 밖 | 6번 제출 설명문과 5번 데모 캡처는 글과 그림입니다. 14:45에 사람이 고치게 되어 있으니 루프는 초안만 씁니다. | 맞음 |
| 토큰 비용을 본다 | `usage.jsonl`에 검토 비용이 쌓이고 패널이 읽습니다. Codex 쪽은 `loop.log`의 토큰 수뿐입니다. | 맞음 |
| 병렬이면 워크트리 | 바퀴 하나씩 순서대로 돕니다. 해당 없음. | 해당 없음 |

## 3. 비어 있는 셋을 어떻게 메우나

1. 검토자에게 테스트 출력을 준다. `tools/claude-review.sh`가 `cd app && npm test` 결과 마지막 30줄을 프롬프트에 붙이면 "끝났다"가 Codex의 말이 아니라 테스트 출력이 됩니다. 테스트가 실패했는데 체크가 되어 있으면 FIX입니다. 샌드박스 밖이라 Codex가 결과를 꾸밀 수 없습니다.
2. 개선 없음 중단. `loop.sh`가 바퀴 끝마다 `git diff --stat`의 해시와 `fix_plan.md`의 체크 수를 적어 두고, 두 바퀴 연속 둘 다 같으면 STOP과 같은 방식으로 멈추고 `loop.log`에 "두 바퀴 변화 없음"을 남깁니다. 그가 든 규칙 그대로입니다.
3. 13:30 읽기 범위를 적어 둔다. `decisions.md` 전체, FIX가 나온 `reviews/loop-N.md` 전부, 그리고 2번(릴레이, 네트워크)과 4b(API 키)의 diff는 사람이 읽습니다. 나머지는 테스트 수만 봅니다. 그가 숫자를 안 주니 우리가 정합니다.

바퀴마다 커밋은 넣지 않습니다. 사람이 안 만지는 노트북에서 git 상태가 꼬이면 복구가 더 어렵습니다. 대신 13:30과 14:30에 사람이 커밋합니다.

## 4. 그가 맞다고 할 부분

검토자를 다른 회사 모델로 두고 도구 없이 diff만 읽게 한 것, 상태를 파일 다섯에 흩어 둔 것, 사람 단계와 에이전트 단계를 한 파일에서 시간순으로 나눈 것은 그의 글 세 편이 권하는 모양 그대로입니다. 그가 든 실패 사례 중 "구현을 안 읽고 밀어 넣기"가 우리에게 제일 가깝고, 3번 항목이 그 대비입니다.

출처: https://addyo.substack.com/p/loop-engineering , https://addyosmani.com/blog/own-the-outer-loop/ , https://addyosmani.com/blog/practical-loop-engineering/

# 계획 심사: 컷 태거 fix_plan은 내일 두 시간 안에 구현되는가

작성 2026-12-14 19시, 고칠 점 반영 20시. gstack `/gstack-plan-ceo-review`를 HOLD SCOPE 모드로 돌린 결과입니다. 심사 대상은 `ralph/fix_plan.md`(에이전트 항목 1~8)와 거기에 얹기로 논의 중인 "친절함" 수정안(POINT 재정의, 용어 감지, shotlog 현장 브리프)입니다. 질문은 하나입니다. 실제 구현이 가능한가. 답은 "핵심 1~4번은 됩니다. 단, 아래 고칠 점 여섯 개를 오늘 밤 반영해야 합니다"입니다.

## 요약

| 항목 | 판정 | 근거 |
| --- | --- | --- |
| 1 안경 웹앱 | 됩니다 | repeat-g2.js 93줄에 화면 생성·갱신·CLICK 처리가 이미 있고, CLICK_EVENT 0이 undefined로 오는 함정도 `?? CLICK_EVENT`로 처리돼 있습니다 |
| 2 릴레이 | 됩니다 | pick-frame-probe가 이미 markers.csv를 쓰는 서버를 갖고 있습니다. 새로 쓰는 건 타임코드 함수와 세 경로입니다 |
| 3 시뮬레이터 종단 | 됩니다 | 시뮬레이터 자동화 API가 `{"action":"up"|"down"|"click"}`를 받습니다. 세 제스처가 전부 자동 재생됩니다 |
| 4 음성 장면 추적 | 됩니다 | 오늘 실측: whisper-server 기동 1.6초, 5초 조각 1.1초, 10초 조각 1.24초, 한국어 정확 |
| 5~8 | 시간 나면 | 5번은 3번의 재생 시나리오 교체라 짧고, 6번은 글쓰기, 7·8번은 여유 항목입니다 |
| 친절함 수정안 | 됩니다 | 코드가 늘어나는 곳은 scene-match.js에 용어 목록 매칭 한 갈래와 shotlog 절 셋입니다. 제스처 수는 그대로입니다 |

막히는 건 코드가 아니라 입력 파일과 루프 운영입니다. 아래 "고칠 점"에 정리했습니다.

## 0A. 전제 점검

실제 문제는 "AI 1차 편집이 두 자리에서 틀린다"입니다. 오프닝 경계를 잘못 잡아 소개를 지우고(갈로아 사고), 훅이 될 문장을 놓칩니다(바퀴벌레 우유). 거기에 성민 님이 더한 문제가 "전문가 문장이 그대로 나가 편집자가 따로 찾아보고 이해해야 모션을 만든다"입니다. 셋 다 편집 시점에는 이미 늦은 정보라, 촬영 중에 PD가 손가락 한 번으로 남기는 게 가장 싼 해법입니다. 계획은 이 문제를 직접 겨눕니다. 대리 지표가 아닙니다.

아무것도 안 하면 드는 비용은 편집자가 갈로아 2편에서 쓴 13개 판본 중 상당 부분, 그리고 매 회차 용어를 검색하는 시간입니다. 측정값은 없고 `docs/10-galloa-backtest.md`의 사례만 있습니다.

## 0B. 기존 코드와 현실 점검

| 하위 문제 | 재사용할 것 | 새로 쓸 것 |
| --- | --- | --- |
| 안경 화면 생성·120ms 갱신 | `app/src/repeat-g2.js` startRepeatGlasses·write·enqueue | 두 줄 레이아웃과 1.5초 플래시 |
| 이벤트 받기 | 같은 파일 58~61줄의 sysEvent/textEvent 합치기와 `?? CLICK_EVENT` | SCROLL_TOP·SCROLL_BOTTOM 분기 |
| 릴레이 전송 | `app/src/repeat-relay-client.js` postRepeat 7줄 | 경로 이름만 바꾼 postTag |
| 릴레이 서버·CSV | `rehearsal/pick-frame-probe/run-g2.mjs` 70~110줄의 createServer·markers.csv 쓰기 | /start /tag /stop, tags.json, shotlog.md |
| 시뮬레이터 자동 입력 | 같은 파일 115~125줄의 `/api/input` 호출 | up·down 액션과 시나리오 배열 |
| 음성 전사 | `app/repeat-voice.js`의 spawn·타임아웃 틀 | whisper-server 자식 프로세스와 HTTP /inference 호출 |
| 장면 핵심어 | 없음 | `app/src/scene-match.js` |

재작성이 아니라 복제 뒤 수정이라 "리팩터링이 더 나쁜가"라는 질문은 생기지 않습니다. 無뚝뚝 원본을 두는 이유는 백업선이기 때문입니다.

현실 점검 행(gstack-plan-reality, ceo 단계):

- REALITY: premise-table finding 아래 전제표 참조, unverified=2 `docs/14-ceo-review.md`
- REALITY: already-done pass 저장소에 커밋이 없어 기준 브랜치 대조는 불가, 작업 파일은 `ls app/src`로 확인(tagger* 없음) `app/src`
- REALITY: surface-check finding whisper-server `--port`·`--inference-path /inference` 확인, 시뮬레이터 `--automation-port`와 `/api/input` up·down·click 확인, evenhub `qr`·`pack` 확인. fix_plan 14행의 "whisper-cli로만"은 4번 항목의 whisper-server와 모순 `ralph/fix_plan.md:14`
- REALITY: binding-decisions pass gstack 결정 기록 없음, 구속 결정은 `AGENTS.md` 첫 절(12/14 12:40 컷 태거 확정)과 fix_plan "확정 사양" `AGENTS.md:1`
- REALITY: numbers finding 아래 수치표 참조, 재측정 필요 1건(실물 G2 지연) `docs/14-ceo-review.md`
- REALITY: deferred-asks pass 연결된 이슈 없음
- REALITY: pr-count pass 해커톤 저장소라 PR 없음, 첫 커밋은 사람 단계의 백업 커밋 하나 `ralph/fix_plan.md:21`

전제표:

| 전제 | 영수증 | 판정 |
| --- | --- | --- |
| 시뮬레이터 자동화가 스크롤을 받는다 | `reference/everything-evenhub/skills/simulator-automation/SKILL.md:127` | 확인 |
| CLICK_EVENT가 undefined로 올 수 있다 | `app/src/repeat-g2.js:60` 처리 코드 | 확인 |
| whisper-server가 조각당 5초 안에 답한다 | 오늘 실측 1.1초(5초 조각), 1.24초(10초 조각) | 확인 |
| 수신 시각 기준은 한 프레임 늦다 | `rehearsal/pick-frame-probe/README.md:21~24` 32~35ms, n=2 | 확인(n이 작음) |
| 실물 G2의 탭 지연이 시뮬레이터와 비슷하다 | 없음 | 미확인 |
| Premiere가 Marker Name, Description, In, Out, Duration, Marker Type 헤더를 받는다 | 없음, 출처마다 다름(`docs/13-reference-repos.md`) | 미확인, 오늘 밤 샘플로 해소 |

수치표:

| 수치 | 값 | 출처 |
| --- | --- | --- |
| whisper-server 기동 | 1.6초 | measured: 오늘 이 맥, large-v3-turbo |
| 5초 한국어 조각 응답 | 1.07~1.10초 | measured: 같은 조건, 2회 |
| 10초 조각 응답 | 1.24초 | measured: 1회 |
| 시뮬레이터 클릭에서 릴레이 수신까지 | 32~35ms | measured: 12/14 프로브, n=2 |
| 현재 테스트 | 14개 통과 | measured: `cd app && npm test` 오늘 |
| 실물 G2 탭 지연 | 모름 | re-measure before gate: 내일 10:30 실물 있으면 |
| 루프 한 바퀴 시간 | 모름 | estimated: 12/14 종단 테스트 때 Codex 한 항목 20~40분 |

## 0C. 12개월 뒤와의 거리

```
  지금                          이 계획                         12개월 뒤
  편집자가 원본 전체를 보고       촬영 중 PD 탭 셋 + 음성 장면     안경이 대본·용어·훅을 알고
  대본과 대조해 가편.             추적 → markers.csv·tags.json·    현장에서 묻고, shotlog가
  AI 1차 편집은 30초 묶음으로     shotlog.md가 편집 전에 나옴.     blocks.json과 용어 카드로
  경계를 추측. 용어는 편집자가    풀어 말한 테이크가 기록됨.        바로 변환. 편집자는 확인만.
  검색.                                                            
```

이 계획은 중간 칸을 통째로 채웁니다. 오른쪽 칸으로 가는 길(tags.json에서 blocks.json 변환기, 용어 카드 자동 생성)은 "하지 않는 것"에 두는 게 맞습니다. 내일은 입력 파일 셋이 나오는 것까지입니다.

## 0G. HOLD SCOPE 점검

복잡도: 새 파일 11개(tagger.html, tagger.js, tagger-state.js, tagger-client.js, timecode.js, scene-match.js, tagger-relay.mjs, tagger-demo/run-g2.mjs, demo-scenario.json, 테스트 3개). 서비스는 릴레이 하나, 자식 프로세스 하나(whisper-server). 8개를 넘지만 각각 50~150줄이고, 합치면 Codex가 한 루프에 한 파일을 끝낸다는 규칙이 깨집니다. 줄이지 않습니다.

최소 변경: 1~4번이 데모의 뼈대입니다. 5번은 3번의 시나리오를 바꾸는 것이라 20분 안이고, 6번은 changelog에서 옮겨 쓰기입니다. 7·8번은 이미 "시간이 남을 때"입니다. 더 미룰 게 없습니다.

불변 조건: 외부 네트워크 없음, 새 패키지 없음, 無뚝뚝 수정 없음, 보내는 쪽 시각 기준. 네 가지 모두 계획에 있고 PROMPT에도 있습니다.

## 0I. 시간 순서로 본 숨은 결정

```
  10:30~11:20 (사람)   scenes.txt·audio.wav 있는가 → 없으면 4번은 --transcript 경로로 떨어짐
                       Premiere 샘플 CSV → 없으면 2번이 임의 헤더를 씀
                       실물 G2 → 없으면 시뮬레이터로 제출(decisions.md에 적음)
  11:30 루프 1 (1번)   repeat-g2.js를 본떠 tagger.js. 숨은 결정: textEvent의 eventType 숫자가
                       1·2로 오는지, SDK enum 이름이 SCROLL_TOP_EVENT인지. docs/02에 있음
  루프 2 (2번)         timecode.js. 숨은 결정: 59.94 논드롭에서 frames = floor(ms*60000/1001/1000)인지
                       round인지. 프로브는 floor. fix_plan에 명시돼 있지 않음 → 고칠 점 5
  루프 3 (3번)         run-g2.mjs 복제. 숨은 결정: 시나리오의 시각 기준(슬레이트=첫 TAKE)
  루프 4 (4번)         whisper-server 자식 프로세스. 숨은 결정: 오디오 파일을 "실시간 속도로" 먹이는가,
                       한 번에 다 돌리는가. 데모는 안경 화면이 시간 따라 바뀌어야 하니 실시간 재생이
                       맞는데 계획에 없음 → 고칠 점 4
  13:30 (사람)         decisions.md 읽기. 한 항목이 60분 넘게 걸렸으면 여기서 처음 알게 됨 → 고칠 점 2
  13:45                Premiere 가져오기 1회
  14:30                STOP, 데모 리허설
```

## 1. 구조

```
  [G2 안경 / 시뮬레이터]                 [노트북]
   tagger.html ──bridge.onEvenHubEvent──▶ tagger.js ──postTag({tag,sentMs})──▶ tagger-relay.mjs
      ▲ 두 줄 화면 ◀──── write() ◀────── tagger-state.js (장면·테이크 순수 함수)      │
      │                                        ▲ /scene 푸시(SSE 또는 폴링)            │ t0Ms, timecode.js
      │                                        │                                        ▼
      │                                  scene-match.js ◀── whisper-server(:8178) ◀── demo/audio.wav 5초 조각
      │                                        │                                        │
      └────────────────────────────────────────┴──── out/<session>/markers.xml · markers.csv · tags.json · shotlog.md
                                                                       │
                                                             13:45 Premiere 파일 > 가져오기(markers.xml)
```

경계는 셋입니다. 안경 쪽은 상태와 표시만 알고 시각은 보내기만 합니다. 릴레이는 시각과 파일을 쥡니다. 음성은 릴레이 안의 한 갈래이고 안경에는 "장면이 바뀌었다"만 밉니다.

단일 실패점은 릴레이 하나입니다. 릴레이가 죽으면 탭은 사라집니다. 데모에서는 노트북 한 대라 받아들이고, 대신 릴레이가 매 태그를 받는 즉시 `out/<session>/events.jsonl`에 한 줄씩 덧붙여 두면 /stop 전에 죽어도 복구됩니다. 이건 고칠 점 6입니다.

보안 경계: 핫스팟 안의 HTTP, 인증 없음. 받는 값은 `{tag, sentMs}` 두 필드라 검증은 열거형 셋과 숫자 하나입니다. 개인 정보 없음. 데모 환경이라 이 이상은 과합니다.

롤백: 코드가 아니라 데모 경로의 롤백입니다. 4번이 안 되면 `--transcript`, 그것도 안 되면 탭 셋만. 둘 다 계획에 있습니다.

## 2. 실패 경로

| 코드 경로 | 무엇이 잘못되나 | 잡나 | 처리 | 화면 |
| --- | --- | --- | --- | --- |
| tagger.js onEvenHubEvent | eventType이 undefined(CLICK 0) | 예 | `?? CLICK_EVENT` | 정상 PICK |
| tagger.js onEvenHubEvent | 더블탭이 CLICK 두 번으로 옴 | 아니오, 틈 | 300ms 안 같은 태그 무시 | 지금은 PICK 두 번 기록 |
| tagger.js postTag | 릴레이 꺼짐(fetch 실패) | 아니오, 틈 | 화면 넷째 줄 `relay?` 1.5초, 로컬 큐에 보관 뒤 재전송 | 지금은 조용히 사라짐 |
| tagger-relay /tag | /start 전에 /tag | 계획에 없음 | 409와 `start first` | STANDBY 유지 |
| tagger-relay /tag | sentMs가 숫자 아님 | 계획에 없음 | 400 | 없음 |
| tagger-relay /stop | out 폴더 쓰기 실패 | 계획에 없음 | 500과 stderr, 메모리 유지 | 없음 |
| whisper-server 자식 | 기동 실패·포트 충돌 | 예 | `--transcript` 경로로 대체, decisions.md | 둘째 줄 음성 갱신 없음 |
| /inference | 응답이 조각 길이보다 오래 | 예 | 조각 10초로 | 장면 전환 늦음 |
| /inference | 빈 텍스트·환각 | 계획에 없음 | 핵심어 없으면 무시(앞으로만 규칙 덕에 되돌아가지 않음) | 변화 없음 |
| scene-match | 두 장면 핵심어가 한 조각에 같이 나옴 | 계획에 있음 | 다음 장면 하나만 넘김 | 둘째 줄 |
| run-g2.mjs | 시뮬레이터 15초 안에 ready 안 됨 | 예(프로브) | 종료, decisions.md | 없음 |

틈 셋(더블탭, 릴레이 끊김, /start 전 /tag)은 1·2번 테스트에 한 줄씩 추가하면 됩니다. 고칠 점 3입니다.

## 3. 위협

핫스팟 안 HTTP 릴레이, 입력은 열거형과 숫자. 명령 주입·SQL·템플릿 없음. 전사 텍스트는 핵심어 비교에만 쓰고 셸로 보내지 않습니다. whisper-server는 127.0.0.1에만 묶습니다(기본값). 위협 모델에서 남는 건 "다른 참가자가 같은 핫스팟에서 /tag를 쏘는 것"이고, 데모 중 가능성 낮음·영향 낮음입니다. 완화 없이 둡니다.

## 4. 데이터 흐름과 상호작용 엣지

```
  탭 → {tag, sentMs} → 릴레이 검증(열거형·숫자) → tc = (sentMs - t0Ms) → 메모리 events[] → /stop에 파일 셋
         │nil: 무시          │틀림: 400              │t0 없음: 409          │빈 events: 헤더만 있는 CSV
```

| 상호작용 | 엣지 | 처리 |
| --- | --- | --- |
| TAKE 두 번 2초 안 | 정지 | 계획에 있음. 두 번째 TAKE는 이벤트로 기록하지 않음 |
| PICK 뒤 PICK(테이크 없이) | 같은 테이크 베스트 중복 | 두 번째는 무시하고 플래시만 |
| 마지막 장면에서 PICK 뒤 TAKE | 장면 고정 | 계획에 있음 |
| 음성이 S3로 넘겼는데 PD가 S2에서 PICK | 충돌 | 계획에 있음. PD 탭 우선, 둘째 줄만 바뀜 |
| 음성 조각에 S1과 S2 핵심어 둘 다 | 건너뜀 방지 | 한 조각에 한 장면만 전진 |
| 페이지 새로 고침 | 상태 유실 | /start 뒤 안경이 /state를 한 번 받아 복원. 계획에 없음, 데모 중 새로 고침 안 하므로 미룸 |

비동기 순서: 공유 상태는 릴레이의 `scene`과 `events[]`입니다. 탭 요청과 /inference 결과가 거의 동시에 올 수 있습니다. Node 단일 스레드라 핸들러는 끼어들지 않지만, "장면을 넘긴 뒤 들어온 PICK"과 "PICK 뒤 들어온 장면 전진"은 결과가 다릅니다. 규칙 "PD 탭 우선"은 전자에서 PICK이 새 장면에 찍히는 걸 막지 못합니다. 해법은 간단합니다. 음성 전진은 안경 표시만 바꾸고 `scene` 변수는 PICK이 닫을 때만 바꿉니다. 지금 확정 사양이 그렇게 읽히지만 두 변수(표시 장면, 기록 장면)를 분리한다고 명시해야 Codex가 하나로 합치지 않습니다. 고칠 점 5에 포함합니다.

## 5. 코드 품질

새 모듈은 기존 패턴(ESM, node --test, vite 미들웨어 아닌 독립 http 서버)에 맞습니다. 중복 위험은 timecode 변환이 run-g2.mjs의 `stamp()`와 tagger-relay 양쪽에 생기는 것인데, 계획이 `app/src/timecode.js`로 분리하라고 했으니 run-g2.mjs도 그걸 import하도록 한 줄 더 적으면 됩니다. 분기 5개 넘는 함수는 scene-match의 매칭 함수가 될 수 있는데 핵심어 목록 순회라 괜찮습니다.

## 6. 테스트

| 새로 생기는 것 | 유형 | 행복 경로 | 실패 경로 | 엣지 |
| --- | --- | --- | --- | --- |
| tagger-state 전이 | 단위 | PICK 뒤 TAKE는 S+1 T1 | PICK 없는 TAKE는 T+1 | 마지막 장면 고정, 2초 안 TAKE 둘은 정지 |
| 이벤트 매핑 | 단위 | 0·1·2가 PICK·POINT·TAKE | undefined는 PICK | 알 수 없는 번호는 무시 |
| timecode | 단위 | 0ms, 1001ms, 3600000ms | 음수 sentMs는 거부 | floor인지 round인지 고정값 |
| CSV 행 | 단위 | 열 순서가 샘플과 같음 | Description에 쉼표 | 빈 events는 헤더만 |
| scene-match | 단위 | 핵심어 일치로 다음 장면 | 빈 전사 | 두 장면 동시 등장 |
| 릴레이 종단 | 통합 | curl start→tag→stop | start 전 tag 409 | 두 세션 연속 |
| 시뮬레이터 종단 | E2E | --verify 통과 | 시뮬레이터 15초 미응답 | sentMs 기준 프레임 일치 |

금요일 새벽 2시 테스트: `run-g2.mjs --verify --audio demo/audio.wav`가 S1→S2→S3 전환 시각과 PICK 프레임을 함께 검증하는 것. 적대적 QA: 오디오 2분 지점에서 PICK과 /inference 결과를 같은 10ms 안에 넣어 기록 장면이 안 바뀌는지. 혼돈 테스트: whisper-server를 중간에 kill해 `--transcript` 대체가 켜지는지. 셋 중 둘째와 셋째는 계획에 없고, 내일 시간상 둘째만 단위 테스트로 넣을 수 있습니다.

갈로아 사건 8건(재촬영 5, PD 개입 3)을 `demo/galloa-events.json`으로 두면 tagger-state 테스트가 실제 리듬으로 돕니다. 오늘 밤 제가 할 수 있는 일이고, 고칠 점 1에 묶습니다.

## 7. 성능

가장 느린 경로는 /inference(1.1초)이고 5초 조각이라 여유가 4초입니다. 메모리는 events[] 수백 건, 조각 WAV 160KB. 조각마다 임시 파일을 쓰지 않고 메모리 버퍼를 multipart로 보내면 디스크 I/O가 없습니다. 안경 갱신은 120ms 디바운스라 초당 8회를 넘지 않습니다. 문제 없습니다.

## 8. 관측

루프 중 사람이 못 보니 로그가 전부입니다. 릴레이는 태그마다 `HH:MM:SS:FF tag S T`를 stdout에 한 줄, /inference마다 `chunk N 1.1s "..."`를 한 줄 찍어야 13:30에 loop.log만으로 재구성됩니다. 계획의 "whisper-server 조각당 응답 시간을 decisions.md에 적는다"는 이 로그에서 읽으면 됩니다. 대시보드는 없고 필요 없습니다.

## 9. 배포

배포가 아니라 데모 기동 순서입니다. (1) `npm run dev` (2) `node app/server/tagger-relay.mjs --audio demo/audio.wav` (3) 시뮬레이터 또는 실물 QR. 이 순서를 `rehearsal/tagger-demo/README.md`에 세 줄로 적는 게 5번 항목에 들어가야 합니다. 14:30 리허설에서 사람이 그대로 따릅니다.

## 10. 1년 뒤

기술 부채는 run-g2.mjs와 tagger-relay가 비슷한 CSV 코드를 갖는 것 하나입니다. 되돌리기 점수 5/5, 새 파일만 추가하고 기존을 안 건드립니다. 다음 주에 tags.json을 blocks.json으로 바꾸는 변환기가 붙으면 이 저장소의 산출물이 `~/.claude/skills/ydy-ai-cut`의 입력이 됩니다. 그때 tags.json의 `events[].sec`가 blocks의 초 단위와 맞아야 하는데 지금 사양에 `sec`가 있어서 맞습니다.

## 11. 화면

안경 화면은 네 상태입니다.

```
  STANDBY ──TAKE──▶ REC(S1 T1) ──PICK──▶ REC(S1 T1 ✓) ──TAKE──▶ REC(S2 T1) ─┐
     ▲                 │ TAKE(PICK 없이)        │                              │
     │                 └──▶ REC(S1 T2)          │ POINT ──▶ 플래시 [ POINT ]   │
     └──────────── /stop 또는 TAKE 두 번 2초 안 ◀───────────────────────────────┘
```

| 상태 | 로딩 | 빈 값 | 오류 | 성공 | 부분 |
| --- | --- | --- | --- | --- | --- |
| STANDBY | 없음 | scenes.txt 없음이면 `S? · scenes.txt?` | 릴레이 없음 `relay?` | `S1 오프닝 · scroll down` | 없음 |
| REC | 없음 | 없음 | 전송 실패 `relay?` | `REC 00:02:15` / `S3 성분표 T2` | 음성 꺼짐이면 둘째 줄 수동만 |
| 플래시 | 없음 | 없음 | 없음 | `[ PICK ] S3 T2` / `saved 00:02:31:08` | 없음 |
| 용어 알림(수정안) | 없음 | 용어 목록 없으면 안 뜸 | 없음 | `용어 반감기 · 풀었나?` 셋째 줄 | 없음 |

AI 슬롭 위험은 낮습니다. 글꼴 크기 조절이 없고 네 줄 안에서 밝기만 다르니 꾸밀 여지가 없습니다. 목업 `docs/09-cut-tagger-visual.html`과 일치합니다. 수정안이 들어가면 목업의 POINT 카드 문구를 바꿔야 합니다.

## 고칠 점 (오늘 밤 반영 완료, 승인 D2·D3·D5·D6)

| 번호 | 무엇 | 어디 | 상태 |
| --- | --- | --- | --- |
| 1 | 친절함 수정안 반영: POINT 뜻, scenes.txt 용어 열, scene-match 용어 감지, shotlog 세 절. 갈로아 8건을 `demo/galloa-events.json`으로 두고 tagger-state 테스트가 읽게 함 | fix_plan 확정 사양·1·4번, PROMPT, scenes.txt, docs/00·09 | 반영됨(D2·D3) |
| 2 | 루프 한 바퀴에 상한. `gtimeout 1500 codex exec ...`로 25분을 넘기면 끊고 다음 루프가 decisions.md를 읽게 함 | ralph/loop.sh | 반영됨(D2·D3) |
| 3 | 실패 경로 셋을 테스트 조건에 추가: 더블탭 300ms 무시, 릴레이 실패 시 `relay?` 플래시와 재전송, /start 전 /tag 409 | fix_plan 1·2번 "끝났다는 증거" | 반영됨(D2·D3) |
| 4 | 오디오 시계 명시: `--audio`는 /start의 t0Ms부터 실시간 속도로 조각을 보내고, 장면 전환 시각은 조각의 시작 sec로 기록 | fix_plan 확정 사양 | 반영됨(D2·D3) |
| 5 | 사양 모순과 빈칸 정리: 14행 "whisper-cli로만"을 whisper-server로, 프레임은 floor로 고정, 표시 장면과 기록 장면을 두 변수로 분리 | fix_plan 확정 사양 | 반영됨 |
| 6 | 릴레이가 태그마다 `events.jsonl`에 한 줄씩 즉시 덧붙임, 태그와 전사 조각을 stdout에 한 줄씩 | fix_plan 2·4번 | 반영됨(D2·D3) |
| 7 | docs/00-brief "만들 것"이 아직 無뚝뚝. 컷 태거로 고치고 친절함 정의를 첫 단락에 | docs/00-brief.md | 반영됨(D2) |
| 8 | (Codex 지적) t0Ms는 릴레이 시계가 아니라 첫 TAKE의 sentMs. 새로 고침 시 시계 리셋 주의 | fix_plan 확정 사양 | 반영됨(사실 정정) |
| 9 | (Codex 지적) Vite가 127.0.0.1에만 묶여 QR 접속 불가, /tag가 릴레이에 안 닿음. 릴레이가 esbuild 번들로 앱을 직접 서빙하고 0.0.0.0:5173 | fix_plan 확정 사양·1·2번, PROMPT | 반영됨(D5) |
| 10 | (Codex 지적) "POINT 뒤 TAKE면 용어 쌍"은 훅 POINT 뒤 정상 TAKE를 오분류. 전사의 용어 일치로 구분하고 용어 POINT에만 다음 TAKE 연결 | fix_plan 확정 사양·4번 | 반영됨(D6) |
| 11 | (Codex 지적) Premiere는 내보내기 샘플만으론 가져오기 보장 없음. 오늘 밤 왕복 확인 | fix_plan 사람 단계 | 확인됨(12/14 18:20). 지적이 맞았습니다. Premiere에 CSV 마커 가져오기가 없어 산출물에 FCP XML(markers.xml)을 추가했고 XML 왕복은 프레임까지 일치 |
| 12 | (Codex 지적) `git add -A` 범위. .gitignore에 .DS_Store, out/, demo/*.wav 추가하고 커밋 전 git status 확인 | .gitignore, fix_plan | 반영됨 |
| 13 | 제출 설명문에 "음성 입력은 오늘 파일, 마이크 경로 없음"을 한 문장으로 | fix_plan 6번 | 반영됨(Codex 지적 수용) |

## 하지 않는 것 (이 심사에서 확인한 범위 밖)

- 거절: 안경 마이크 경로, 클라우드 STT, BLE, CEP 패널, 더블탭·롱프레스 제스처, 포스터 제작. 이유는 fix_plan "하지 않는 것"과 같습니다.
- 미룸: tags.json에서 blocks.json 변환기와 용어 카드 자동 생성(다음 주), 페이지 새로 고침 뒤 상태 복원, whisper-server kill 혼돈 테스트. 셋 다 내일 데모에 영향이 없습니다.

## 이미 있는 것

`repeat-g2.js`, `repeat-relay-client.js`, `pick-frame-probe/run-g2.mjs`, `repeat-voice.js`의 spawn 틀, `reference/evenhub-templates/asr`의 오디오 연결 예시. 계획이 넷을 다 재사용합니다. `repeat-voice.js`는 PROMPT에 없으니 4번 항목 파일 칸에 "spawn·타임아웃 틀은 app/repeat-voice.js 참고"를 한 줄 더하면 좋습니다(고칠 점 5에 포함).

## 12개월 이상과의 차이

내일이 끝나면 왼쪽 칸(편집자가 추측)에서 중간 칸(현장 파일 셋)으로 옮겨 갑니다. 오른쪽 칸까지는 변환기 하나와 용어 카드 연결이 남습니다.

## 실패 모드 등록

| 코드 경로 | 실패 | 잡나 | 테스트 | 화면 | 로그 |
| --- | --- | --- | --- | --- | --- |
| postTag | 릴레이 끊김 | 고칠 점 3 뒤 예 | 1번 | `relay?` | 콘솔 |
| /tag | start 전 | 고칠 점 3 뒤 예 | 2번 | 없음 | stdout 409 |
| whisper-server | 기동 실패 | 예 | 4번 | 둘째 줄 수동만 | decisions.md |
| /inference | 느림 | 예 | 4번 | 전환 늦음 | stdout 조각 시간 |
| 릴레이 프로세스 | 죽음 | 고칠 점 6 뒤 부분 | 없음 | 모든 탭 무반응 | events.jsonl 남음 |
| 시뮬레이터 | 미응답 | 예 | 3번 | 없음 | decisions.md |
| 더블탭 | PICK 둘 | 고칠 점 3 뒤 예 | 1번 | 플래시 한 번 | 없음 |

고칠 점 반영 전 CRITICAL GAP은 "릴레이 끊김을 조용히 삼김" 하나였고, 고칠 점 3·6 반영으로 닫혔습니다.

## 구현 작업 (심사에서 나온 것만)

- [x] T1 (P1, 사람 20분 / 에이전트 없음) ralph/fix_plan.md, ralph/PROMPT.md, app/scenes.txt, docs/00-brief.md, docs/09 목업: 고칠 점 1·3·4·5·6·7 반영. 확인: `grep -c ", " ralph/fix_plan.md`가 0, `cd app && npm test` 14개 그대로.
- [x] T2 (P1, 사람 5분) ralph/loop.sh: `gtimeout 1500` 감싸기. 확인: `zsh -n ralph/loop.sh`.
- [x] T3 (P1, 사람 15분) demo/galloa-events.json: 갈로아 재촬영 5·PD 개입 3을 `{sec, tag, note}`로. 확인: `node -e 'JSON.parse(...)'`.
- [ ] T4 (P1, 성민 님 30분) demo/audio.wav 3분과 scenes.txt 다섯 줄 실제 대사·용어. 확인: `ffprobe demo/audio.wav`가 16000Hz mono.
- [ ] T5 (P1, 성민 님 10분) Premiere 마커 하나 내보내 demo/premiere-marker-export.csv. 확인: 파일 첫 줄에 헤더.
- [ ] T6 (P2, 사람 2분) `codex exec`로 빈 질문 한 번 돌려 로그인·사용량 확인. 확인: 응답 한 줄.

## 완료 요약

```
  +====================================================================+
  |            계획 심사 요약 (HOLD SCOPE)                              |
  +====================================================================+
  | 모드                 | HOLD SCOPE                                  |
  | 시스템 점검          | 커밋 0, 테스트 14 통과, 재사용 코드 4곳 확인  |
  | Step 0               | 새 접근 결정 없음, 고칠 점 13개 반영, D4 해결  |
  | 1 구조               | 1 (릴레이 단일 실패점, events.jsonl로 완화)   |
  | 2 실패 경로          | 11 경로, 틈 3                                |
  | 3 위협               | 0 (핫스팟 안 HTTP, 완화 없이 수용)            |
  | 4 데이터/상호작용    | 6 엣지, 미처리 1 (새로 고침, 미룸)            |
  | 5 품질               | 1 (timecode 중복, import로 해결)             |
  | 6 테스트             | 표 작성, 틈 2 (적대적·혼돈)                   |
  | 7 성능               | 0                                            |
  | 8 관측               | 1 (태그·조각 stdout 한 줄)                    |
  | 9 기동 순서          | 1 (README 세 줄)                              |
  | 10 1년 뒤            | 되돌리기 5/5, 부채 1                          |
  | 11 화면              | 1 (POINT 카드 문구, 수정안 반영 시)           |
  | 하지 않는 것         | 거절 6, 미룸 3                                |
  | 실패 모드            | 7, CRITICAL GAP 0 (반영 뒤)                   |
  | 외부 리뷰            | Codex gpt-6-sol 완료, 6건(Critical 2, High 3, Medium 1), 전부 반영 |
  | 현실 점검 행         | 7/7, 미확인 전제 2                            |
  +====================================================================+
```

## Codex 외부 리뷰 (gpt-6-sol, 읽기 전용, 2026-12-14 20:04)

```
CODEX SAYS (plan review, outside voice):
Critical  타임코드의 시계 기준이 맞지 않습니다. 웹앱 performance.now()와 릴레이 /start의 t0Ms는 다른 실행 환경의 값입니다.
Critical  앱과 릴레이가 만나는 경로가 없습니다. Vite는 127.0.0.1에만 묶이고 /tag 프록시가 없어 단위 테스트가 통과해도 시연 경로는 끊깁니다.
High      녹음 파일을 장면 추적에 쓰는 시계가 정의되지 않았습니다. 마이크 경로가 없어 "현장에서 다시 설명하게 한다"는 가치는 실제 촬영에서 작동하지 않습니다.
High      Premiere 검증 순서가 뒤집혀 있습니다. 내보낸 샘플이 가져올 수 있는 형식이라는 보장이 없습니다.
High      POINT 개정안은 훅 POINT 뒤 정상 TAKE를 용어 쌍으로 오분류합니다.
Medium    첫 백업 커밋의 git add -A 범위가 통제되지 않습니다.
Recommendation: 시계와 실행 경로를 먼저 단일 종단 시연으로 검증하고 파일 기반 음성 추적을 후순위로 because 핵심 마커의 시각과 전달 경로가 성립하기 전에 가장 복잡한 기능을 쌓습니다.
VERDICT: FINDINGS
```

| 지적 | 판정 | 처리 |
| --- | --- | --- |
| 시계 기준 | 맞음. 사양 7행 "첫 번째가 t0"의 뜻은 그랬지만 8행이 릴레이 시계로 읽혔습니다 | t0Ms = 첫 TAKE의 sentMs로 명시, 새로 고침 주의 추가 |
| 실행 경로 | 맞음. 제 리뷰가 놓친 Critical입니다 | D5 승인. 릴레이가 esbuild 번들로 앱 서빙, 0.0.0.0:5173, Vite 안 띄움 |
| 오디오 시계 | 맞음. 고칠 점 4와 같은 지적 | 반영. 마이크 경로 없음은 의도된 범위이고 제출 설명문에 한 문장으로 밝힘(6번) |
| Premiere 순서 | 맞음 | 오늘 밤 왕복(내보내기 뒤 같은 파일 가져오기) 확인을 사람 단계에 |
| POINT 오분류 | 맞음. 승인 직후의 안에 있던 결함 | D6 승인. 전사 용어 일치로 구분 |
| 백업 커밋 범위 | 맞음 | .gitignore 보강, 커밋 전 git status |
| 권고(음성 후순위) | 이미 그 순서입니다. 1~3번이 음성 4번 앞에 있습니다 | 변경 없음 |

교차 모델 비교: 제 리뷰(Claude, HOLD SCOPE 11절)와 Codex(gpt-6-sol)는 오디오 시계, 백업 범위, 정직한 설명문에서 겹쳤고, Codex가 실행 경로와 시계 기준과 POINT 오분류 셋을 더 잡았습니다. 셋 다 "단위 테스트는 통과하는데 종단이 끊기는" 종류라 내일 13:30에야 드러날 것들이었습니다.

## 결정 원장

| ID | 질문 | 답 | 반영 범위 |
| --- | --- | --- | --- |
| D1 | 심사 모드 | HOLD SCOPE | 확장 제안 없음, 실패 경로·테스트·순서만 |
| D1b | Codex 외부 리뷰 실행 | 돌리기 | 1회, gpt-6-sol(host 설정), 입력 24만 토큰 중 캐시 18.6만 |
| D1c | gstack 업그레이드 | 지금 | 1.111.0.0에서 1.111.2.0 |
| D2 | 친절함 수정안 반영 | 반영 | fix_plan·PROMPT·scenes.txt·docs/00·09, galloa-events.json |
| D3 | 루프 상한·실패 경로 셋·오디오 시계·events.jsonl | 넷 다 | loop.sh, fix_plan 1·2·4번 |
| D4 | 데모 오디오 준비 방법 | 사용자: 지금 있는 콘텐츠에서 자르기 | 「술_장홍제」 촬영 원본 11:54~14:54를 demo/audio.wav로, 전사와 scenes.txt 작성 |
| D5 | 실행 경로 | 릴레이가 앱도 서빙 | fix_plan 확정 사양·1·2번, PROMPT |
| D6 | POINT 구분 기준 | 전사의 용어 일치 | fix_plan 확정 사양·4번 |

Approval readiness: PASS (D2, D3, D4, D5, D6의 답과 범위가 위 표와 같고, 반영된 파일이 그 범위만 바꿨습니다.)

## 반영 뒤 확인

- `zsh -n ralph/loop.sh` 통과, `node -e JSON.parse` galloa-events.json 통과, docs/09 스크립트 파싱 통과.
- `grep -c ", "` fix_plan 0, PROMPT 0, docs/00 0, docs/14 0.
- `cd app && npm test` 14개 통과(변경 없음, 새 테스트는 내일 Codex가 씁니다).
- 아티팩트 "컷 태거 G2 화면 시연" 재발행(POINT 문구).

## GSTACK REVIEW REPORT

| Review | Trigger | Why | Runs | Status | Findings |
|--------|---------|-----|------|--------|----------|
| CEO Review | `/gstack-plan-ceo-review` | Scope & strategy | 1 | CLEAR | mode: HOLD SCOPE, 0 critical gaps, 0 unresolved |
| Outside Review | codex (gpt-6-sol), plan-review | Independent 2nd opinion | 1 | completed | 6 findings; 6 resolved; 0 unresolved |
| Eng Review | `/gstack-plan-eng-review` | Architecture & tests (required) | 0 | not run | 내일 Codex 루프가 구현과 테스트를 겸하므로 생략 |
| Design Review | `/gstack-plan-design-review` | UI/UX gaps | 0 | not installed | 안경 4줄 화면, 해당 없음 |
| DX Review | `/gstack-plan-devex-review` | Developer experience gaps | 0 | not installed | 해당 없음 |

- OUTSIDE COVERAGE: provider codex, model gpt-6-sol, phase plan-review, completed, 6 findings all integrated (2 Critical, 3 High, 1 Medium).
- CROSS-MODEL: native Claude HOLD SCOPE review and codex gpt-6-sol overlapped on audio clock, backup commit scope and honest submission text; codex alone found the execution path, the clock basis and the POINT misclassification.
- VERDICT: CEO CLEARED; eng review not run by choice (tomorrow's agent loop writes the tests). Implementable as planned; demo/audio.wav, its transcript and scenes.txt are in place.

NO UNRESOLVED DECISIONS

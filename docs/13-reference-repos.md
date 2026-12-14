# 참고 저장소 목록 (피클·vooy 2차 답, 2026-12-14 저녁)

Codex에는 "읽고 구조만 참고, 복사한 줄은 changelog에 출처 표기"로 줍니다. 랄프톤 규칙은 사전 코드 재사용을 허용하되 기존/신규 구분을 요구합니다(`docs/04-ralphthon.md`). 아래 코드는 내일 안경 실기에서 도는지 검증되지 않았습니다.

## 1. 안경 쪽 (이미 클론됨)

| 저장소 | 위치 | 쓰는 데 |
| --- | --- | --- |
| even-realities/everything-evenhub | `reference/everything-evenhub/` | Codex·Claude 공식 스킬 15종. 싱글탭은 sysEvent, 스크롤은 textEvent로 나뉘어 들어오는 것, CLICK_EVENT가 0이라 protobuf에서 undefined로 오는 함정. 1번 항목 전에 반드시 읽힘 |
| even-realities/evenhub-templates | `reference/evenhub-templates/` | minimal(탭 카운트)이 1번 뼈대, text-heavy가 둘째 줄 표시, asr이 4번 음성 연결 틀(STT 부분은 빈 스텁) |
| maurricemccann/even-hub-teleprompter | 미클론 | 대본·큐 표시, 위아래 스와이프 넘김, textContainerUpgrade로 깜빡임 없는 갱신 |
| robsartin/teleprompter, btstevens1984az/Even-G2-pitchBeam | 미클론 | 장면 표시 레이아웃 참고 |
| Even Hub 문서 Your First App | hub.evenrealities.com/docs/get-started/quickstart/first-app | 시뮬레이터, app.json, QR 사이드로드 |

## 2. 릴레이·마커 쪽

| 저장소 | 쓰는 데 |
| --- | --- |
| Mudxiej/obs-marker-tool | 핫키 → Python 로컬 서버 POST → markers.csv·markers.json·premiere_sequence.xml 동시 생성. 2번 릴레이와 구조가 같음 |
| sangeetmore/clip-it | Premiere 2024+ Import Markers 형식(Marker Name, Description, In, Out, Duration, Marker Type, HH:MM:SS:FF) |
| editingtools.io CSV→마커 가이드 | 열 이름이 Timecode In, Name, Comment(선택 Colour, Timecode Out)여야 한다고 함. clip-it과 다름 |
| conform.niamori.ai 마커 내보내기 안내 | 버전에 따라 탭 구분일 수 있음 |

두 출처가 열 이름을 다르게 말하므로, 10:30 사람 단계에서 내일 쓸 Premiere에서 마커 하나를 내보내 `demo/premiere-marker-export.csv`로 두고 Codex가 그 모양을 그대로 따르게 합니다.

## 3. whisper (4번 음성 장면 추적)

| 자료 | 쓰는 데 |
| --- | --- |
| GustavBlack/susurroLive 문서 | 조각마다 whisper-cli를 새로 부르면 모델 로드만 약 5초. 5초 조각에는 못 씀 |
| whisper.cpp examples/stream, livestream.sh | 모델 상주 실시간 예제, 조각 겹침과 중복 제거 |

이 맥에는 `whisper-server`, `whisper-stream`, `whisper-cli`가 모두 `/opt/homebrew/bin`에 있고 모델은 `~/.cache/whisper-cpp/ggml-large-v3-turbo.bin`입니다. 4번은 whisper-cli 반복 호출이 아니라 `whisper-server`를 한 번 띄워 HTTP로 조각을 보내는 구조로 바꿨습니다.

## 4. 대본 위치 추적

| 저장소 | 쓰는 데 |
| --- | --- |
| mbeato/teleprompter | 전사를 대본 앞쪽 창과 정렬, 커서는 앞으로만. "현재+다음 장면만" 규칙과 같은 발상 |
| founden-bot/voice-follow | 의존성 없는 TS 약 130줄. 단어 단위라 대화체엔 약함 |
| EdNutting/autocue, ShayneP/local-teleprompter | 로컬 STT로 위치, 건너뛰기·되돌아가기. ShayneP는 한국어 포함 |

전부 대본을 글자 그대로 읽는 상황 기준이라 약들약 대화체에는 장면별 핵심어 방식이 여전히 안전합니다. 다만 "앞으로만, 현재와 다음 장면만 후보"는 가져옵니다.

12/14 밤 메모: `reference/` 폴더는 라이선스가 섞여 있어 공개 저장소(verdecabron/g2-cut-tagger)에는 넣지 않았습니다. 로컬에만 있고 에이전트는 그대로 읽습니다.

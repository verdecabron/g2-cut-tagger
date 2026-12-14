# G2 와 Even Hub SDK 사실 정리

2026-12-12 공식 문서([hub.evenrealities.com/docs](https://hub.evenrealities.com/docs))와 공식 스킬 원문(`reference/everything-evenhub/skills/`)에서 옮겼습니다. 세부 시그니처는 `reference/everything-evenhub/skills/sdk-reference/SKILL.md` 가 가장 정확합니다.

## 구조

앱은 웹앱입니다. 우리 코드는 Vite 로 띄운 HTML+TS 이고, 아이폰의 Even 앱이 WebView 로 열어 BLE 로 안경에 그립니다. 카메라와 스피커는 없고 마이크 4개와 IMU 가 있습니다. 당일 LLM 호출은 폰이 닿는 서버(노트북 LAN 또는 공개 URL)에서 합니다.

## 화면

| 항목 | 값 |
| --- | --- |
| 캔버스 | 576×288, 4비트 녹색 16단계, 검정은 투명 |
| 컨테이너 | 한 페이지 최대 12개, 글·목록 8개, 이미지 4개, 입력 받는 컨테이너는 정확히 1개 |
| 글 길이 | 시작 페이지 1000자, 갱신(`textContainerUpgrade`) 2000자, 전체 화면에 약 400~500자 |
| 글꼴 | 크기·굵기·정렬 조절 없음, 줄 높이 27px, `\n` 줄바꿈 |
| 갱신 속도 | BLE 큐가 느려 120ms 디바운스 권장, 이미지는 100ms 간격·전체 갱신 약 800ms |
| 한글 | 펌웨어 글꼴 범위의 유니코드 지원. 12/7 시뮬레이터에서 한글 한 줄 확인, 실물은 미확인 |

핵심 호출 순서는 `waitForEvenAppBridge()` 다음 `createStartUpPageContainer()` 이고, 글 갱신은 `textContainerUpgrade()`, 목록 변경은 `rebuildPageContainer()` 로만 됩니다.

## 입력

`bridge.onEvenHubEvent(e => ...)` 로 받습니다. 종류는 클릭(0), 더블클릭(3), 스크롤 위·아래(1, 2), 길게 누름(9)과 떼기(10, SDK 0.0.14 이상)입니다. `eventSource` 가 1 이면 오른쪽 안경다리, 2 면 R1 반지, 3 이면 왼쪽입니다. 더블클릭은 시스템 종료 다이얼로그 관례로 씁니다.

## 소리

`bridge.audioControl(true, AudioInputSource.Glasses | Phone)` 로 켜고 `event.audioEvent.audioPcm` 으로 PCM 16kHz, 16비트 LE, 모노가 옵니다. 안경 마이크는 `createStartUpPageContainer` 뒤에만 켜지고 권한 `g2-microphone` 이 필요합니다. 폰 마이크는 `phone-microphone` 입니다. **SDK 에 음성 인식(STT)이 없습니다.** 공식 `asr` 템플릿도 `src/asr/stt.ts` 가 빈 스텁이라 Deepgram, Soniox, Whisper 같은 제공자를 직접 붙입니다. 음성 출력 API 도 없습니다.

## 그 밖의 장치 API

`getDeviceInfo()`(모델, 배터리, 착용 여부), `onDeviceStatusChanged()`, `getUserInfo()`, `getAppLocation()` 과 연속 위치(권한 `location`), `imuControl()`, `setLocalStorage()/getLocalStorage()`, 폰 앨범·카메라 선택이 있습니다.

## 네트워크

외부 `fetch()` 는 `app.json` 의 `network` 권한에 호스트 화이트리스트를 적어야 하고 CORS 도 통과해야 합니다. 빈 화이트리스트는 `evenhub pack` 이 거부합니다.

## 개발 흐름

```bash
npm run dev -- --host 0.0.0.0 --port 5173 --strictPort   # 폰이 닿게
evenhub-simulator http://localhost:5173                  # 데스크톱 시뮬레이터
evenhub qr --url "http://<노트북 LAN IP>:5173"            # Even 앱 개발자 모드의 Scan QR
evenhub pack                                             # .ehpk 묶기(제출용)
```

이 맥에는 2026-12-12 에 `@evenrealities/evenhub-cli` 0.3.1 과 `@evenrealities/evenhub-simulator` 를 전역 설치했습니다. SDK 최신은 0.0.16 이고 `app/` 도 0.0.16 입니다. 시뮬레이터는 플러그인 화면만 보여 주고 위젯과 알림은 실물이 필요합니다.

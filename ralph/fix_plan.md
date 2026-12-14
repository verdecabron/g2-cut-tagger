# 당일 계획: 촬영장 라이브 컷 태거 (위에서부터 한 루프에 하나)

작성 2026-12-14 12:40, 고침 2026-12-14 19:40(계획 심사 `docs/14-ceo-review.md` 반영). 출품작은 컷 태거입니다. 설계 근거는 `docs/08-decision-brief.md`와 `docs/06-shoot-to-cut-idea.md` 2~4절·12~13절, 화면과 데모 순서는 `docs/09-cut-tagger-visual.html`, 효과 범위는 `docs/10-galloa-backtest.md`입니다. 無뚝뚝 코드는 백업선이라 읽기만 합니다. 사람 단계는 에이전트가 건너뜁니다.

## 왜 만드는가 (제출 설명문과 심사 답변의 첫 문장)

약들약에서 좋은 영상은 친절한 영상이고, 친절함은 어려운 말을 중학생도 알게 풀어 주는 것입니다. 지금은 편집자가 촬영 뒤에 전문가 문장을 검색해 이해하고 카드를 만듭니다. 이 앱은 촬영 중에 PD가 손가락 한 번으로 "여기 걸린다"를 남기고, 어려운 용어가 나오면 안경이 알려 주어 PD가 전문가에게 한 번 더 풀어 말하게 합니다. 쉬운 말 버전을 편집자가 지어내지 않고 전문가가 현장에서 말한 것을 기록합니다. 그 기록이 AI 1차 편집이 틀리는 두 자리(오프닝 경계, 훅 누락)와 용어 카드의 입력이 됩니다.

## 확정 사양 (에이전트가 매 루프 지키는 것)

- 제스처 셋. CLICK_EVENT는 PICK(이 테이크가 베스트), SCROLL_TOP_EVENT는 POINT(여기 걸린다), SCROLL_BOTTOM_EVENT는 TAKE(테이크 경계, 첫 번째가 t0). TAKE는 "흐름이 끊겼다 다시 시작하는 모든 순간"에 누릅니다(문장 재촬영, PD 끼어듦 뒤 재개 포함. 근거 `docs/10-galloa-backtest.md`). 더블탭과 롱프레스는 쓰지 않습니다. 같은 태그가 300ms 안에 두 번 오면 두 번째는 버립니다. 정지는 릴레이의 /stop 또는 TAKE를 2초 안에 두 번입니다(두 번째 TAKE는 이벤트로 기록하지 않습니다).
- POINT의 구분은 전사로 합니다. POINT 시각 앞뒤 전사 문장에 `app/scenes.txt`의 용어가 있으면 "용어", 없으면 "훅 후보"입니다. 용어 POINT 뒤에 오는 TAKE만 "풀어 말한 테이크"로 연결합니다. 뒤에 TAKE가 온다는 것만으로 용어로 보지 않습니다(훅 POINT 뒤에 보통의 다음 TAKE가 오는 정상 흐름을 오분류하기 때문입니다). 음성 경로가 꺼져 있으면 POINT는 "걸림"으로만 남기고 편집자가 나눕니다.
- 시각은 보내는 쪽에서 찍습니다. 안경 웹앱이 이벤트를 받는 순간 `performance.now()`를 payload의 `sentMs`로 넣습니다. t0Ms는 릴레이 시계가 아니라 첫 TAKE의 `sentMs`입니다(같은 웹앱 시계여야 뺄셈이 맞습니다). 릴레이는 `sentMs - t0Ms`로 타임코드를 만들고 수신 시각은 로그에만 둡니다(12/14 종단 테스트에서 수신 시각을 쓰면 32~35ms, 한 프레임 늦었습니다). 안경 페이지를 새로 고치면 `performance.now()`가 0부터 다시 시작하니 세션 중 새로 고침은 하지 않고, 하면 릴레이가 다음 TAKE를 새 t0로 받아 `decisions.md`에 적습니다.
- 타임코드는 59.94fps 논드롭으로 `HH:MM:SS:FF`. 프레임은 `Math.floor(ms * 60000 / 1001 / 1000)`입니다(프로브와 같은 내림). fps는 릴레이 설정 한 곳에서만 바꿉니다.
- 장면 변수는 둘입니다. "표시 장면"은 음성 추적이 바꾸고 안경 둘째 줄에만 쓰입니다. "기록 장면"은 PICK이 닫을 때만 다음으로 넘어가고 모든 이벤트의 scene 값은 이것입니다. 둘을 한 변수로 합치지 않습니다. 음성 추적은 커서가 앞으로만 움직이고 후보는 "현재 표시 장면과 다음 장면"뿐입니다. 한 조각에 두 장면 핵심어가 같이 나와도 한 장면만 전진합니다. 건너뛴 장면은 미등장으로 남깁니다.
- 대본 장면 목록은 `app/scenes.txt`에서 읽습니다. 한 줄에 장면 하나, 형식은 `S2 에탄올에서 아세트알데하이드로: 에탄올, 효소, 알데 | 용어: 아세트알데하이드=알데, 효소=효소`입니다. 핵심어와 용어 어간은 전사 문장에 부분 문자열로 들어 있으면 맞은 것으로 봅니다(whisper가 같은 말을 아세트알데이드·아세트알데히드로 다르게 적어서 어간 `알데`로 잡습니다). 용어는 `표시명=어간`이고 `=어간`이 없으면 표시명이 어간입니다. `| 용어:` 부분은 없어도 됩니다. 화면 둘째 줄은 `S3 성분표  T2`처럼 장면과 테이크입니다. PICK이 장면을 닫고, 그다음 TAKE는 다음 장면의 T1입니다. PICK 없이 TAKE를 누르면 같은 장면의 다음 테이크입니다. 마지막 장면에서는 장면이 넘어가지 않습니다.
- 화면은 두 줄이 기본(`REC  00:02:15`, `S3 성분표  T2`), 대기 중에는 `STANDBY`와 `S1 오프닝 · scroll down`. 태그 때 넷째·다섯째 줄에 `[ PICK ]  S3 T2`, `saved 00:02:31:08`을 1.5초 띄웠다 지웁니다. 전사에 그 장면의 용어가 나오면 셋째 줄에 `용어 세마글루타이드 · 풀었나?`를 띄우고, 다음 TAKE가 오거나 20초가 지나면 지웁니다. 릴레이 전송이 실패하면 넷째 줄에 `relay?`를 1.5초 띄우고 태그를 로컬 큐에 두었다가 다음 성공 때 함께 보냅니다. 글꼴 크기 조절은 없고 밝기만 다릅니다. 갱신은 120ms 디바운스, `textContainerUpgrade`.
- 실행 경로는 프로세스 하나입니다. `app/server/tagger-relay.mjs`가 `rehearsal/pick-frame-probe/run-g2.mjs`처럼 esbuild로 SDK를 번들해 `tagger.html`과 js를 직접 서빙하고 `0.0.0.0:5173`에 묶입니다. Vite는 띄우지 않습니다(無뚝뚝 Vite 설정은 127.0.0.1에만 묶여 있고 건드리지 않습니다). 안경과 시뮬레이터는 `http://<노트북 IP>:5173/tagger.html`로 들어오고 같은 호스트의 `/tag`로 보냅니다.
- 산출물은 넷. `out/<session_id>/events.jsonl`(태그를 받는 즉시 한 줄씩 덧붙임, 릴레이가 죽어도 남는 원장), `markers.csv`(열 이름과 구분자는 `demo/premiere-marker-export.csv`를 따르고, 없으면 Marker Name, Description, In, Out, Duration, Marker Type. Description은 `S3 T2 best take`처럼 장면과 테이크), `tags.json`(session_id, fps, scenes, events[{tc, sec, tag, scene, take, action, kind}]. kind는 POINT에만 있고 term, hook, flag 중 하나), `shotlog.md`(장면별 테이크와 베스트, 훅 후보와 그 전사 문장, 용어의 첫 등장 시각과 풀어 말한 테이크 시각과 안 풀고 지나간 용어, 미등장 장면). 모두 /stop 때 같은 session_id 폴더에 씁니다.
- 오디오 시계. 릴레이가 `--audio demo/audio.wav`로 켜지면 오디오의 0초를 t0(첫 TAKE)에 맞추고, 조각을 실시간 속도로 보냅니다(5초 조각을 4초마다, 1초 겹침). 장면 전환과 용어 등장의 시각은 조각 시작 sec로 기록합니다. 한 번에 다 돌리지 않습니다.
- 로그. 릴레이는 태그마다 `HH:MM:SS:FF TAG S T`를, 전사 조각마다 `chunk N 1.1s "..."`를 stdout에 한 줄씩 찍습니다. 13:30에 사람이 `loop.log`만 읽어도 재구성되게 합니다.
- 외부 네트워크와 새 패키지는 쓰지 않습니다. 생성 API 키는 쓰지 않습니다. 음성은 4번 항목에서만, 입력은 `demo/audio.wav` 파일, 처리는 로컬 `whisper-server`(자식 프로세스, 127.0.0.1:8178)로만 합니다. 마이크 경로는 만들지 않습니다.

## 사람 단계 (오늘 밤)

- [x] `demo/audio.wav` 준비됨(12/14 20:30). 「술_장홍제」 촬영 원본 오디오 11:54~14:54, 16kHz 모노 180초. 얼굴 빨개짐 질문에서 에탄올·아세트알데하이드·효소·아시안 플러시·숙취해소제·자백까지 이어집니다. `demo/audio-transcript.txt`(초, 문장)가 `--transcript` 대체 경로의 입력이고 `demo/audio.srt`가 원본 전사입니다. `app/scenes.txt` 다섯 줄은 이 오디오의 실제 대사로 썼습니다. 5초 조각 시험: 0초 "알겠습니다 그러면은", 40초 "아세트알데히드라는 물질로 바뀝니다", 120초 "어지러운 것은 에탄올".
- [ ] Premiere에서 마커 하나를 만들어 내보내고(마커 패널 Export Markers) `demo/premiere-marker-export.csv`로 둔 뒤, 그 파일을 다른 시퀀스에 Import Markers로 다시 가져와 꽂히는지 확인합니다. 내보낸 파일이 곧 가져올 수 있는 형식이라는 보장이 없어서 왕복을 오늘 확인합니다.
- [ ] `demo/galloa-events.json`(갈로아 2편의 재촬영 5건·PD 개입 3건)이 있는지 봅니다. 1번 항목 테스트가 읽습니다.
- [x] `codex exec` 점검 완료(12/14 20:30). ChatGPT 로그인, 모델 gpt-6-sol, 한 줄 답에 7~9초. stderr에 Notion·Vercel 원격 MCP 인증 오류 2건이 매번 뜨지만 실행은 막지 않습니다(둘 다 Codex 플러그인 `openai-curated-remote/notion`, `vercel@claude-plugins-official`이라 `-c mcp_servers={}`로는 안 꺼짐. 끄려면 `~/.codex/config.toml`의 해당 `[plugins."…"]`를 `enabled = false`). "skills context budget 초과로 스킬 설명 전부 제거" 경고도 뜨는데, 루프는 PROMPT가 파일을 직접 읽게 하므로 영향 없습니다.

## 사람 단계 (10:30~11:20)

- [ ] 위 오늘 밤 항목이 다 있는지 다시 봅니다.
- [ ] 실물 G2 배정 여부 확인. 받았으면 2번 항목이 끝난 뒤 `evenhub qr --url "http://$(ipconfig getifaddr en0):5173/tagger.html"`로 띄워 싱글탭·스크롤 위·스크롤 아래가 각각 다른 이벤트로 오는지 봅니다. 그 전에는 `rehearsal/pick-frame-probe/run-g2.mjs --verify`로 시뮬레이터만 확인합니다. 못 받았으면 시뮬레이터 경로로 제출한다고 `decisions.md`에 적습니다.
- [x] 백업 커밋 완료(12/14 밤, 7469c98). 無뚝뚝 0단계, pick-frame-probe, 컷 태거 계획이 `main`에 있습니다. 공개 저장소라 `.omc/`, `.claude/`, `reference/`(제3자 코드), `docs/research/samples/`(내부 제작 자료)는 `.gitignore`로 뺐고 로컬에는 그대로 있습니다. 아침에는 `git status --short`만 보고 바뀐 게 있으면 한 번 더 커밋합니다.
- [ ] 노트북 핫스팟 연결, 릴레이가 쓸 노트북 IP를 `decisions.md` 첫 줄에 적는다.
- [ ] 트랙 3 코치(유승호 님)에게 개발자 모드 QR 허용 여부 확인, 답을 `docs/00-brief.md`에 적는다.
- [ ] 첫 프롬프트를 고정한다. 백업 커밋 뒤 `git add ralph docs demo/galloa-events.json demo/audio-transcript.txt app/scenes.txt && git commit -m "첫 프롬프트: 컷 태거 fix_plan·PROMPT"`. 심사자가 첫 프롬프트와 그 변화를 묻는다(`docs/04-ralphthon.md` 5절). 13:30 뒤 PROMPT나 fix_plan을 고치면 그때마다 커밋해 변화가 git log에 남게 한다.
- [x] GitHub 공개 저장소 https://github.com/verdecabron/g2-cut-tagger 에 푸시 완료(12/14 밤). 제출 링크의 '저장소'가 이것입니다. 루프 중 커밋은 에이전트가 하지 않으니 13:30 뒤 사람이 `git add -A && git commit && git push`로 올립니다.
- [ ] `caffeinate -dims ralph/loop.sh` 시작. 11:30 전에 루프 1번이 돌기 시작하는 것까지 본다.

## 에이전트 단계

| | 항목 | 파일 | 끝났다는 증거 |
| --- | --- | --- | --- |
| [ ] | 1. 안경 웹앱. `app/tagger.html`과 `app/src/tagger.js`를 새로 만든다. `app/scenes.txt`를 읽어 장면·핵심어·용어를 들고 있고, 확정 사양의 장면·테이크 규칙(PICK이 기록 장면을 닫음, 표시 장면은 따로)을 `app/src/tagger-state.js`에 순수 함수로 둔다. `app/src/repeat-g2.js`의 startRepeatGlasses·write·enqueue에서 화면 생성과 120ms 갱신 틀을 가져오고, `bridge.onEvenHubEvent`에서 CLICK, SCROLL_TOP, SCROLL_BOTTOM을 받아 `{tag, sentMs}`를 `postTag()`로 보낸다. 300ms 안 같은 태그는 버린다. 전송 실패는 `relay?` 플래시와 로컬 큐. 화면은 확정 사양의 두 줄, 셋째 줄 용어 알림, 1.5초 플래시 | `app/tagger.html`, `app/src/tagger.js`, `app/src/tagger-state.js`, `app/src/tagger-client.js`(`repeat-relay-client.js`의 postRepeat를 본뜸, 실패 큐 포함), `app/src/scenes-parse.js`(scenes.txt 한 줄을 {no, name, keywords, terms}로) | `app/src/tagger-state.test.js`에 이벤트 번호와 태그 매핑(undefined는 PICK), 장면·테이크 전이(PICK 뒤 TAKE는 다음 장면 T1, PICK 없는 TAKE는 같은 장면 T+1, 마지막 장면 고정), 300ms 중복 버림, 2초 안 TAKE 둘은 정지, 플래시 문구, scenes.txt 파싱(용어 열 있음·없음) 테스트 8개 이상. `demo/galloa-events.json`을 읽어 8건을 순서대로 넣었을 때 테이크 수가 기대값과 같은 테스트 1개. `npm test` 통과 | |
| [ ] | 2. 릴레이 서버. `app/server/tagger-relay.mjs` 한 파일. `rehearsal/pick-frame-probe/run-g2.mjs`의 esbuild 번들·createServer 틀을 본떠 `tagger.html`과 번들 js를 서빙하고 `0.0.0.0:5173`에 묶는다. `POST /start`(session_id 생성, out 폴더), `POST /tag`({tag, sentMs}, 첫 TAKE의 sentMs를 t0Ms로, /start 전이면 409, 값이 틀리면 400, 받는 즉시 `events.jsonl`에 한 줄과 stdout 한 줄), `GET /state`(안경이 새로 고침 뒤 복원용), `GET /scene`(SSE, 4번이 표시 장면과 용어 알림을 민다), `POST /stop`(markers.csv, tags.json, shotlog.md 저장). 타임코드 변환은 `app/src/timecode.js`로 분리하고 run-g2.mjs도 그것을 쓴다 | `app/server/tagger-relay.mjs`, `app/src/timecode.js`, `app/src/shotlog.js` | `app/src/timecode.test.js`에 59.94fps 변환(0ms, 1001ms, 3600000ms, 내림 확인)과 CSV 행 생성(Description에 쉼표가 있을 때 따옴표) 테스트, `app/src/shotlog.test.js`에 미등장 장면과 용어 절 테스트 2개, `npm test` 통과. curl로 start→tag→stop 하면 `out/<session_id>/`에 넷이 생기고, start 전 tag는 409. 브라우저로 `http://127.0.0.1:5173/tagger.html`이 열린다 | |
| [ ] | 3. 시뮬레이터 종단 재생. `rehearsal/pick-frame-probe/run-g2.mjs`를 `rehearsal/tagger-demo/run-g2.mjs`로 복제해 2번 릴레이를 자식으로 띄우고 시나리오(down=TAKE, 20초 뒤 down, click=PICK, up=POINT, STOP)를 `/api/input`의 `{"action":"down"|"click"|"up"}`로 재생하고 생성 파일을 검증한다. 프레임 검증은 수신 시각이 아니라 sentMs 기준 | `rehearsal/tagger-demo/run-g2.mjs`, `rehearsal/tagger-demo/README.md`(기동 순서 세 줄: 릴레이, 시뮬레이터 또는 QR, 시나리오) | `node rehearsal/tagger-demo/run-g2.mjs --verify`가 PICK 1건·POINT 1건·프레임 일치로 통과하고, stdout 끝에 항목·기대값·실제값·PASS/FAIL 네 열의 표를 찍는다(이 표가 제출 설명문 ③에 그대로 들어간다). `result.json` 저장. 12/14 프로브에서 실패했던 프레임 검사가 sentMs 기준으로 통과 | |
| [ ] | 4. 음성 장면 추적과 용어 감지(파일 입력). 기본 프롬프터 AI 모드를 우리 조각으로 다시 만든다. 입력은 마이크가 아니라 `demo/audio.wav`(16kHz 모노)이며 릴레이가 `--audio demo/audio.wav`로 켜지면 먼저 `whisper-server -m ~/.cache/whisper-cpp/ggml-large-v3-turbo.bin -l ko --port 8178`을 자식 프로세스로 한 번 띄우고(12/14 실측: 기동 1.6초, 5초 조각 1.1초, 10초 조각 1.24초. 조각마다 whisper-cli를 새로 부르면 모델 로드만 약 5초라 못 씀), 오디오 0초를 t0에 맞춰 5초 조각을 4초마다 메모리 버퍼로 HTTP `/inference`에 보내고(spawn·타임아웃 틀은 `app/repeat-voice.js` 참고), 결과 글자를 `app/src/scene-match.js`에 넣는다. 핵심어가 맞으면 표시 장면을 넘기고(/scene SSE), 용어가 나오면 용어 알림을 민다. POINT가 오면 그 시각 앞뒤 조각의 전사에 용어가 있는지로 term·hook을 정하고 term이면 다음 TAKE를 풀어 말한 테이크로 연결한다. TAKE·PICK·POINT는 그대로 사람이 누른다. 안경 마이크·폰 마이크 경로는 만들지 않는다 | `app/server/tagger-relay.mjs`(--audio, whisper-server 자식, /scene 푸시), `app/src/scene-match.js`, `app/src/tagger.js`(장면·용어 푸시 수신) | `app/src/scene-match.test.js`에 핵심어 매칭, 두 장면 동시 등장 시 한 장면만 전진, 빈 전사 무시, 용어 감지, POINT term·hook 판정 테스트 5개, `npm test` 통과. `node rehearsal/tagger-demo/run-g2.mjs --verify --audio demo/audio.wav`에서 S1→S2→S3이 오디오 시각에 맞춰 넘어가고 shotlog.md에 용어 절과 미등장 목록이 있다. whisper-server 조각당 응답 시간을 stdout 로그에서 읽어 `decisions.md`에 적는다(4초보다 길면 조각을 10초로, 서버가 안 뜨면 `--transcript` 텍스트 경로로 대체) | |
| [ ] | 5. 3분 데모 재생과 화면 캡처. `docs/09-cut-tagger-visual.html`의 "3분 데모에서 보이는 순서" 표를 시나리오로 옮겨 4번 오디오와 함께 재생하고 PICK 직후, 용어 알림이 뜬 직후, 장면이 넘어간 직후, STOP 직후 화면을 저장한다 | `rehearsal/tagger-demo/demo-scenario.json`, `ralph/demo-pick.png`, `ralph/demo-term.png`, `ralph/demo-scene.png`, `ralph/demo-stop.png` | 네 PNG가 있고 markers.csv에 PICK, POINT 각 1행 이상, shotlog.md에 장면 다섯 줄과 용어 절 | |
| [ ] | 6. 제출 설명문 초안. 심사 기준(`docs/04-ralphthon.md` 4절: 처음에 무엇이 안 됐고, Codex와 무엇을 바꿨고, 어떻게 작동을 확인했는지, 물리 세계 연결)의 순서를 그대로 절 제목으로 쓴다. ① 처음에 안 됐던 것은 리허설 기록에서 가져온다: Vite가 127.0.0.1에만 묶여 안경 QR로 못 열림(12/14), CLICK 이벤트 번호가 undefined로 옴(12/7), 수신 시각으로 프레임을 찍으면 한 프레임 늦음(12/14 32~35ms), whisper-cli를 조각마다 부르면 모델 로드 5초(12/14). ② Codex가 바꾼 것은 `ralph/changelog.md`를 루프 순서대로 옮기고 각 줄에 ①의 어느 문제를 푼 것인지 붙인다. ③ 확인 방법은 `npm test` 개수, `run-g2.mjs --verify`의 기대값 대 실제값 표, Premiere Import Markers 결과. ④ 물리 세계 연결은 안경 탭 → 릴레이 → markers.csv → Premiere 타임라인 → 편집자 브리프(shotlog.md)의 한 줄 흐름. 그 뒤에 에이전트가 맡은 일(위 "왜 만드는가" 목적 포함), 기존(12/13 이전 無뚝뚝 틀과 12/14 pick-frame-probe)과 신규(당일) 두 절, 스톱워치 반박 문장(`docs/08-decision-brief.md` 47행)을 넣는다. "음성 입력은 오늘 파일이고 안경 마이크 경로는 아직 없다"를 숨기지 않고 한 문장으로 적는다. 3000자 이내 | `ralph/submission.md` | 파일이 있고 ①~④ 절 제목이 심사 기준 순서이며, ①에 리허설 문제 넷, ③에 기대값 대 실제값 표, 기존/신규 두 절, 정직한 문장이 들어 있다 | |
| [ ] | 7. (시간이 남을 때) Premiere 마커 CSV 실제 가져오기 확인용 샘플. 2번 서버로 만든 markers.csv를 `ralph/sample-markers.csv`로 복사하고 README에 Premiere 마커 패널 Import Markers 순서를 적는다 | `ralph/sample-markers.csv`, `ralph/README.md` | 파일이 있다. 실제 가져오기는 사람이 13:45에 한다 | |
| [ ] | 8. (시간이 남을 때) Even Hub 패키징. `reference/evenhub-templates/minimal/app.json`을 본떠 `app/app.json`을 만들고 `network`에 릴레이 호스트를 적는다 | `app/app.json` | `evenhub pack`이 오류 없이 `.ehpk`를 만든다 | |

## 사람 단계 (13:30~15:15)

- [ ] 13:30 `decisions.md`와 `loop.log` 끝부분을 읽는다. 막힌 항목은 표를 고쳐 루프를 다시 시작한다.
- [ ] 13:45 Premiere에서 `out/<session_id>/markers.csv`를 마커 패널 Import Markers로 가져와 타임라인에 꽂히는지 1회 확인한다. 안 되면 CSV 헤더와 타임코드 형식을 `decisions.md`에 적고 2번 항목을 다시 연다.
- [ ] 14:30 `touch ralph/STOP`. `rehearsal/tagger-demo/README.md`의 기동 순서대로 실물(또는 시뮬레이터)에서 데모 순서를 한 번 끝까지 돌린다.
- [ ] 14:45 포스터(16:9, 문안은 `rehearsal/POSTER-tagger.md`에 12/14 밤 작성)와 `ralph/submission.md`를 ralphthon.org/physical/submit 초안에 저장한다. 시연 캡처 링크는 `ralph/demo-*.png` 넷 또는 `docs/09` 아티팩트.
- [ ] 15:15 제출. 링크 3개는 저장소, 시연 캡처, 결정 브리프.

## 하지 않는 것

- 오디오 파형 싱크, 클라우드 STT, 안경·폰 마이크 경로, BLE 직접 제어, Premiere CEP 패널 신규 개발, RETAKE·CG 태그, 더블탭·롱프레스, 모션·용어 카드 자동 생성, tags.json에서 blocks.json 변환(다음 주).
- 無뚝뚝 코드 수정. `app/src/main.js`, `app/src/repeat*.js`, `app/src/question.js`, `app/vite.config.js`는 읽기만 한다.
- 포스터 이미지 제작. 사람이 한다.

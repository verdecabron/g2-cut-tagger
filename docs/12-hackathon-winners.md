# Anthropic 해커톤 우승작과 우승자 공개 저장소 (2026-12-14 조사)

내일 랄프톤 준비용입니다. 공식 글(claude.com)에 적힌 우승작과 GitHub 링크를 먼저 두고, 2차 출처(집계 사이트, 갤러리)는 따로 표시했습니다. 출처가 2차뿐인 항목은 확인 안 된 것으로 봅니다.

## 1. 우승자가 공개한 Claude Code 스킬·설정 저장소

| 저장소 | 누가, 어느 해커톤 | 들어 있는 것 | 비고 |
| --- | --- | --- | --- |
| [affaan-m/ECC](https://github.com/affaan-m/everything-claude-code) (옛 이름 everything-claude-code) | Affaan Mustafa. 2025년 9월 Anthropic x Forum Ventures 해커톤(NYC)에서 zenith.chat으로 우승. 2026년 2월 Cerebral Valley x Anthropic 해커톤에서는 AgentShield를 만들었다(수상 아님) | 에이전트 72, 스킬 328, 명령 심 99. tdd-workflow, verification-loop, search-first, autonomous-loops(순차 파이프라인·PR 루프·DAG), strategic-compact, continuous-learning, security-review, cost-aware-llm-pipeline 등. Claude·Codex·Cursor·Gemini·OpenCode 공용 | MIT, 별 약 32만. 설치 `npx ecc-universal@2.2.3 setup` 또는 `/plugin marketplace add https://github.com/affaan-m/ECC` 뒤 `/plugin install ecc@ecc`. 내일 바로 쓸 만한 것은 search-first, verification-loop, autonomous-loops 세 개의 SKILL.md 문구 |
| [anthropics/skills](https://github.com/anthropics/skills) | Anthropic 공식 | Agent Skills 표준 형식(SKILL.md, references/, scripts/, assets/)의 기준 저장소 | 스킬 형식 자체를 볼 때 |
| [claude.com/plugins/superpowers](https://claude.com/plugins/superpowers) | Opus 4.7 해커톤 2위 Wrench Board의 제작자가 썼다고 공식 글에 적힘 | 스킬 프레임워크(obra/superpowers) | 우승자가 만든 게 아니라 우승자가 쓴 것 |

해커톤 "방법론"을 담은 스킬은 우승자 작품이 아니지만 두 개가 있습니다. [SidTheKid-dotcom/hackathon-playbook](https://github.com/SidTheKid-dotcom/hackathon-playbook)(행사 해독, 아이디어 킬 테스트, 빌드, 검증, 데모, 결정 방어의 단계별 참조 파일)과 [shravankumawat17/hackathon-winner-skill](https://github.com/shravankumawat17/hackathon-winner-skill)(아이디어 점수·제출 점검 스크립트)입니다. 둘 다 Agent Skills 형식입니다.

## 2. Built with Opus 4.6 Claude Code 해커톤 (Cerebral Valley 공동, 500명, 1주, 공식 글 2026-04-20)

| 순위 | 작품 | 누가 | 무엇 | GitHub |
| --- | --- | --- | --- | --- |
| 1위 | CrossBeam | Mike Brown, 개인상해 변호사, 코드 한 줄 안 씀 | 캘리포니아 주택 허가 서류 보정, 지자체 일괄 처리와 보정 서한 초안 | [mikeOnBreeze/cc-crossbeam](https://github.com/mikeOnBreeze/cc-crossbeam) |
| 2위 | Elisa | Jon McBee, 소프트웨어 엔지니어, 딸 과학전람회용 | 아이용 블록 IDE, 시각 스펙을 에이전트가 마이크로컨트롤러 코드로 | [zoidbergclawd/elisa](https://github.com/zoidbergclawd/elisa) |
| 3위 | PostVisit.ai | Michał Nedoszytko, 심장내과 의사 | 진료 뒤 진단 설명·근거 제시, 의사 감독 | 없음(사이트·영상만) |
| Keep Thinking상 | TARA | Kyeyune Kazibwe, 우간다 교통부 | 대시캠 영상으로 도로 투자 평가 보고서 | [Kye256/tara-transport-assessment](https://github.com/Kye256/tara-transport-assessment) |
| 창의 탐구상 | Conductr | Asep Bagja Priandana | 브라우저 MIDI 악기, Claude가 드럼·베이스·멜로디 실시간 생성, C 엔진을 WebAssembly로 | [nanassound/conductr](https://github.com/nanassound/conductr) |

출처: [공식 글](https://claude.com/blog/meet-the-winners-of-our-built-with-opus-4-6-claude-code-hackathon). 갤러리 227개 작품은 [Cerebral Valley](https://cerebralvalley.ai/e/claude-code-hackathon/hackathon/gallery).

## 3. Built with Opus 4.7 Claude Code 해커톤 (약 5일, 상금 API 크레딧 10만 달러, 공식 글 2026-06-15)

| 순위 | 작품 | 누가 | 무엇 | GitHub |
| --- | --- | --- | --- | --- |
| 1위 | Medkit | Bedirhan Keskin, 이스탄불 의사 출신 엔지니어 | 레지던트용 진료 시뮬레이터, 에이전트가 임상 지침 기준으로 채점. Managed Agents 사용 | [bedriyan/medkit-app](https://github.com/bedriyan/medkit-app) |
| 2위 | Wrench Board | Alexis Chapellier, 전자 수리, RepairMind 창업자 | 회로도·보드뷰·증상으로 측정할 패드를 짚어 주는 진단 에이전트 | [Junkz3/wrench-board](https://github.com/Junkz3/wrench-board) |
| 3위 | Maieutic | Paula Vásquez-Henríquez, 칠레 CS 강사 | 코드 전에 스펙을 쓰게 하는 IDE, 의도 차이 리뷰, 강사 대시보드 | 없음(maieutic.dev) |
| 창의상 | Virtual Puppet Theater | Rene Hangstrup Møller | 웹캠·음성으로 인형극, AI 동료 인형, Three.js·MediaPipe | [rhmoller/virtual-puppet-theater](https://github.com/rhmoller/virtual-puppet-theater) |
| Keep Thinking상 | MaestrIA | Benjamin Torralbo, 칠레 칠로에, 코딩 경험 없음 | 사진·음성으로 집수리 진단, 근처 기술자 지도 | 없음(maestriachile.cl) |
| Managed Agents상 | ARIA | Idriss Benguezzou, Adam Hnaien | 공장 기계 감시·작업지시 생성 5개 에이전트 | [zestones/Aria](https://github.com/zestones/Aria) |

출처: [공식 글](https://claude.com/resources/articles/meet-the-winners-of-built-with-opus-4-7-claude-code-hackathon).

## 4. Claude Opus 4.8 Build Day (2026-06-13 샌프란시스코, 12시간, 310명, 공식 글 2026-06-17)

| 순위 | 작품 | 누가 | 무엇 | GitHub |
| --- | --- | --- | --- | --- |
| 1위 | Tekton | Holly Tang, Austin Burgess | 당나라 건축 3D 복원, 부재마다 사료 출처 추적 | [tangxiya-star/Tekton](https://github.com/tangxiya-star/Tekton) |
| 2위 | Sim Francisco | Tanmayi Priya Dasari, Tejas Prabhune | 센서스 기반 샌프란시스코 합성 주민 1만 명 디지털 트윈, 여론 예측 | [tejasprabhune/simfrancisco](https://github.com/tejasprabhune/simfrancisco) |
| 3위 | Custom Universe | Jake Stevens, Mauricio Pereira | 폰 사진 한 장을 편집 가능한 3D 장면으로, 로보틱스 합성 데이터용 | [jss8649/image-edit-realtime-hackathon](https://github.com/jss8649/image-edit-realtime-hackathon) |

출처: [공식 글](https://claude.com/resources/articles/meet-the-winners-of-our-claude-opus-4-8-build-day-hackathon). 12시간 행사라 내일과 가장 비슷한 조건입니다.

## 5. 그 밖의 행사 (2차 출처, GitHub 미확인)

- Built with Claude Japan 2026(225작, 결선 9, ClaudeDevs X 2026-12-04): 1위 Backfull(소형 운송사 대기·공차 기록과 화주 설명문), 2위 よみどころ(47개 도도부현 허가 안내를 출처 달린 지도로), 3위 HIRAKU(소규모 제조사 CAE 시뮬레이션, Claude가 테스트 선택·설계 수정). 가작 TSUMUGI, 外付けの目(시각장애인 비주얼노벨), 継ぐ(장인 노하우를 승인 가능한 규칙으로). GitHub 링크 없음. 출처 [집계](https://agihunt.info/en/p/1a23e47524e505f1cc516b82897), [갤러리](https://cerebralvalley.ai/e/built-with-claude-japan2026/hackathon/gallery.md).
- Built with Claude: Life Sciences(Gladstone, Cerebral Valley, 299작): Trialign(임상시험 매칭), NCypher(소아 뇌종양), Extremolith, Provinans. 출처 [X](https://x.com/claudeai/status/2078189433992495429).
- Push to Prod Seoul(Anthropic, Replit, 한국투자, 2026-06-17 코엑스, 2시간, 99명): 우승 스타트업 Hits. 출처 [서울경제](https://en.sedaily.com/technology/2026/06/19/claude-developers-coach-one-on-one-as-anthropic-korea).
- Portland Built With Claude(52팀): 4위 Claude Brand Builder. 출처 [글](https://writing.alteredcraft.com/p/portland-built-with-claude-meet-the).

## 6. 내일에 적용할 공통점

- 우승작은 거의 다 "그 사람만 아는 현장 문제"였습니다. 변호사의 허가 서류, 의사의 진료 시뮬레이터, 수리공의 보드뷰, 교통부 직원의 대시캠, 목수 아들의 집수리. 코드 경험이 없는 사람이 1위를 두 번 했습니다. 컷 태거는 PD의 현장 판단이라 같은 결입니다.
- 12시간 행사(4.8 Build Day) 1~3위는 전부 GitHub가 열려 있고 데모 URL이 있습니다. 제출 링크 셋(저장소, 시연 캡처, 결정 브리프)을 준비한 게 맞습니다.
- 수상 설명에 "에이전트가 무엇을 맡았나"가 꼭 들어갑니다(Managed Agents상, 5개 에이전트 구성). 하네스 20점은 ralph/PROMPT.md와 changelog.md를 그대로 보여 주면 됩니다.
- ECC의 search-first, verification-loop, autonomous-loops 세 스킬 문구는 PROMPT.md의 "먼저 검색한다", "매 루프 npm test", "끝나면 DONE 파일"과 같은 생각입니다. 따로 설치할 필요 없이 이미 들어 있습니다.

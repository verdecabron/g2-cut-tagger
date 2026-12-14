# 컷 태거 · Even Realities G2 해커톤 (BOLD SEOUL 2026 랄프톤)

행사장에서는 Codex 로 작업합니다. 진입 문서는 `AGENTS.md`(Codex) 와 `CLAUDE.md`(Claude Code) 이고 내용은 같습니다.

| 폴더 | 내용 |
| --- | --- |
| `docs/00-brief.md` | 일정, 당일 시간표, 주최 측에 확인할 것, 성공 조건 |
| `docs/01-direction.md` | 두 아이디어 비교, 차별점, 추천 방향, 당일 단계 |
| `docs/02-g2-facts.md` | G2 와 Even Hub SDK 의 제약을 한 장으로 정리 |
| `docs/03-setup-and-models.md` | 모델 라우팅, Codex 에서 Fable 쓰는 법, 요금제와 API |
| `docs/04-ralphthon.md` | 랄프톤 개념과 랄프 루프, 이번 회차 규칙·공식 시간표·제출 방식, 지난 회차 교훈 |
| `docs/05-codex-status.md` | 12/7부터 12/13까지 Codex 작업 현황, 확인된 것과 안 된 것, 다음 수정 세 가지 |
| `docs/research/` | 12/7 세션이 모은 질문 연구(사고실험, 오당기) |
| `app/` | 12/7 리허설용 Even Hub 앱(Vite + SDK 0.0.16, 테스트 포함) |
| `rehearsal/` · `rehearsal/screens/` | 오프라인 리허설 HTML, 당일 시연 대본 |
| `reference/evenhub-templates/` | 공식 템플릿 4종(`asr` 가 마이크 배선 예시) |
| `reference/everything-evenhub/` | 공식 스킬 15종 원문(SDK 레퍼런스, UI 규칙 등) |
| `tools/ask-fable.sh` | Codex 에서 Fable 판단만 빌리는 스크립트 |
| `docs/06-shoot-to-cut-idea.md` | 촬영장 라이브 컷 태거: 피클과 구체화한 대안 출품작과 내 의견 |
| `docs/08-decision-brief.md` · `.html` | 세 자문 의견을 한 장으로 모은 결정 브리프(마크다운은 에이전트용, html은 아티팩트 원본) |
| `docs/07-vooy-questions.md` | vooy에게 물을 출품작 선택 질문 묶음 |
| `docs/09-cut-tagger-visual.html` | 컷 태거 G2 화면 시연(눌러 보는 목업, 아티팩트 원본) |
| `docs/10-galloa-backtest.md` | 갈로아 2편 실제 편집 기록으로 컷 태거 효과 사후 검증 |
| `docs/11-questions-round2.md` | 2차 자문 질문(음성 장면 추적, 붙여 넣기용) |
| `docs/12-hackathon-winners.md` | Anthropic 해커톤 우승작·우승자 공개 저장소 조사 |
| `docs/13-reference-repos.md` | 피클·vooy 2차 답의 참고 저장소와 쓰임 |
| `docs/14-ceo-review.md` | 계획 심사(gstack HOLD SCOPE): 구현 가능성, 실패 경로, 고친 점, Codex 외부 리뷰 |
| `demo/galloa-events.json` | 갈로아 2편 실제 사건 8건, 태거 상태 테스트 고정값 |
| `rehearsal/POSTER-tagger.md` | 컷 태거 포스터 문안과 3분 데모 멘트 |
| `rehearsal/poster/` | 포스터 HTML 원본과 1920×1080 PNG 초안. 헤드리스 Chrome으로 렌더 |
| `demo/premiere-roundtrip/` | 12/14 Premiere 2027 왕복 증거. XML 가져오기는 되고 CSV는 안 됨 |
| `demo/audio.wav` · `audio-transcript.txt` | 장홍제 편 촬영 원본 11:54~14:54, 3분. 4번 음성 추적 입력과 --transcript 대체 입력 |
| `ralph/` | 당일 랄프 루프: 첫 프롬프트, 계획, 결정 기록, `loop.sh` |

## 바로 쓰는 명령

```bash
cd app && npm ci && npm test            # 프로토타입 테스트
cd app && npm run dev                   # 127.0.0.1:5173
evenhub-simulator 'http://127.0.0.1:5173/?g2=1'   # 다른 터미널
evenhub qr --url "http://$(ipconfig getifaddr en0):5173"   # 실물 G2 에 띄울 때(개발자 모드)
```

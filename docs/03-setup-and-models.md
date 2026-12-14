# 작업 환경 — 모델 라우팅, Codex 에서 Fable, 요금제와 API

## 지금(준비 단계, Claude Code)

메인 세션은 `/model` 로 Fable 을 고릅니다. 판단과 설계는 메인이 하고 나머지는 `.claude/omc.jsonc` 가 싼 모델로 보냅니다.

| 역할 | 모델 | 쓰는 일 |
| --- | --- | --- |
| 메인 세션 | Fable(세션 모델) | 방향 판단, 설계, 사양 확정, 최종 검토 |
| planner, architect, critic | opus | 계획안, 구조 검토 |
| executor, debugger, verifier, code-reviewer, test-engineer, designer | sonnet | 코드 작성, 수정, 테스트, 검증 |
| explore, writer, document-specialist | haiku | 코드 조회, 문서 조회, 문서 작성 |

메인에서 긴 파일 읽기나 브라우저 탐색을 직접 하지 않고 위임해 결론만 받습니다. 편집은 메인이 "바꿀 곳과 바꿀 내용"을 정확히 적어 executor 에 넘기고, 끝나면 ASCII 패턴으로 스팟체크합니다(한글 grep 은 NFC 문제로 놓칠 수 있음).

## 행사장(Codex 만 사용)

이 맥의 Codex 는 0.155.1, 기본 모델 `gpt-6-sol`, 추론 medium 입니다. 프로젝트 진입 문서는 `AGENTS.md` 입니다.

Fable 의 판단이 필요하면 `tools/ask-fable.sh "질문"` 으로 부릅니다. 이 스크립트는 `claude -p --model claude-fable-5-1` 을 읽기 전용 도구로만 돌립니다. 전제가 하나 있습니다. **이 맥 터미널의 claude CLI 는 2026-12-12 기준 로그인돼 있지 않습니다**(`claude auth status` 가 loggedIn false). 행사 전에 터미널에서 `claude login` 을 한 번 해야 합니다. 구독 로그인이라 API 크레딧이 아니라 Max 한도를 씁니다.

행사 규칙이 "Codex 만"을 도구 제한으로 둔다면 이 스크립트는 쓰지 않습니다. 그때는 Codex 의 추론 단계를 `high` 로 올려서 판단하고, 구현은 medium 으로 내립니다(`codex -c model_reasoning_effort=high`).

## 요금제와 API(2026-11-26 확인, support.claude.com)

- 구독(Pro, Max)은 API 호출권이 아닙니다. 대화형 Claude 와 Claude Code 를 구독 한도 안에서 쓰는 것입니다.
- Max 에는 월 100달러의 API 크레딧이 딸려 옵니다. Team 은 Standard 좌석 20달러, Premium 좌석 100달러를 팀이 합쳐 씁니다. 이 크레딧은 **연결된 Console 조직의 API 키로 부를 때만** 쓰이고, 구독 로그인으로 돌리는 `claude -p` 와 대화형 세션에는 쓰이지 않습니다.
- 그러니 Codex 안에서 Claude 를 부르는 길은 둘입니다. 구독 로그인 `claude -p`(`tools/ask-fable.sh`, 구독 한도 소모) 또는 Console API 키로 Anthropic SDK 호출(Max 크레딧 100달러 소모). 해커톤 하루는 전자로 충분합니다.
- 금액과 정책은 바뀔 수 있어 당일 전에 claude.com/pricing 을 다시 봅니다.

## 공식 스킬 설치(성민님이 직접)

Even Realities 가 Claude Code 와 Codex 용 공식 스킬 15종을 배포합니다. 이 세션에서는 플러그인 설치가 권한으로 막혀 원문만 `reference/everything-evenhub/` 에 복사해 두었습니다. 설치하려면 터미널에서 아래를 실행합니다.

```bash
codex plugin marketplace add even-realities/everything-evenhub
```

그다음 Codex 를 다시 열고 `/plugins` 에서 `everything-evenhub` 를 설치합니다. 스킬은 `$quickstart`, `$sdk-reference createStartUpPageContainer`, `$glasses-ui`, `$test-with-simulator` 처럼 부릅니다. Claude Code 쪽은 `/plugin marketplace add even-realities/everything-evenhub` 와 `/plugin install everything-evenhub@everything-evenhub` 입니다.

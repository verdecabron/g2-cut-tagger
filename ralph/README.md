# 12/15 당일 랄프 루프

하나의 드라이버가 `fix_plan.md`의 선행 관계를 따라 항목을 선택합니다. `PROMPT.md`는 구현 지시, `GOOD.md`는 검증 기준, `changelog.md`는 통과한 변경 기록, `IMPOSSIBLE.md`는 재시도와 불가 기록입니다.

## 실물 G2 1분 제스처 확인 (루프 전)

```bash
node rehearsal/gesture-check/run.mjs          # 안경용. 출력된 evenhub qr 명령으로 띄우고 세 제스처를 한 번씩
node rehearsal/gesture-check/run.mjs --sim    # 시뮬레이터 자동 입력 down·click·up 으로 자체 검사
```

기대 출력은 TAKE, PICK(eventType=undefined 또는 0), POINT 한 줄씩입니다. 글 한 줄짜리 화면이라 목록 UI처럼 쓸기를 삼키지 않습니다.

## 시작과 상태 확인

행사 당일 Claude 교차 검토 사용이 허용된 경우, 깨끗한 작업 트리에서 실행합니다.

```bash
cd ~/samdu34/g2-hackathon
caffeinate -dims ralph/loop.sh --review
tail -f ralph/loop.log
```

위 명령에 양의 정수를 붙이면 최대 바퀴 수를 지정합니다. `--optional`은 5·6번의 검토가 끝난 뒤 7·8번을 시도합니다. 드라이버는 허용 경로만 커밋하고, 바퀴 끝에 `ralph/board.json`(상황판용 요약)을 커밋한 뒤 `origin`으로 푸시합니다(실패해도 루프는 계속, `RALPH_NO_PUSH=1`이면 푸시 생략). 바퀴 ID와 상태는 `ralph/.loop/state.json`, 검증 출력과 판정은 `ralph/.loop/round-<ID>/`에 저장되며 보통의 재시작에도 이어집니다. 재시작할 때 루프가 종료된 PID의 잠금을 회수합니다. 검토 완료 커밋 직후 중단됐다면 예상한 커밋과 검증 로그가 일치하는 경우 완료 상태를 복구합니다. 일치하지 않으면 HEAD와 작업을 보존하고 중지합니다. 검토 상태는 상태 파일을 기준으로 확인합니다.

13:30 KST에 5·6번으로 전환합니다. 14:30 KST가 Codex·npm·시뮬레이터·검토의 절대 마감입니다. 시뮬레이터 검증은 각 60초 상한으로 PD 다음 호스트 순서로 실행합니다.

- `DONE`은 데모와 설명문(5·6번)이 검토까지 완료되어 드라이버 상태 파일에 검증 세션과 근거가 남은 상태입니다. 7·8번은 선택입니다. 미완료 기능과 대체 경로는 불가 기록과 설명문에 남습니다.
- `BLOCKED`는 5·6번 중 미완료 항목이 있고 가능한 다음 항목도 없는 상태입니다.
- `STOP`은 `touch ralph/STOP`으로 요청합니다. 진행 중 바퀴는 마감 범위에서 끝내고 새 바퀴를 시작하지 않습니다. 다시 시작하려면 STOP 신호를 치웁니다.
- `DEADLINE`은 14:30 마감입니다. 마감에 남은 작업과 로그는 그대로 보관합니다. `LIMIT`은 지정한 바퀴 수에 도달한 상태입니다.

13:30에는 마지막 바퀴의 npm 로그, `check-good.log`, `review.md`와 `IMPOSSIBLE.md`를 읽습니다. 13:45에는 Premiere에서 `out/<session_id>/markers.xml`을 파일 > 가져오기로 확인합니다. 실제 데모에서 쓴 세션을 지정해 최종 점검합니다.

```bash
node tools/check-good.mjs --stage final --session <세션_ID>
```

9번 판정이 구현됐고 현장 API 사용이 허용되면 최종 명령에 `--judge`를 붙입니다. 버튼 전용 대체 데모에는 `--fallback`을 붙입니다. 14:30 이후 사람만 실물 리허설과 제출을 진행합니다.

검토와 용어 풀이의 현장 사용량은 `ralph/.loop/usage.jsonl`에 기록합니다.

## 상태판

`node tools/build-status.mjs`는 저장소의 상태판을 빌드합니다. 공개 상태판은 Vercel에 마지막으로 배포된 내용을 보여 줍니다. 드라이버가 바퀴마다 `ralph/board.json`을 커밋·푸시하므로 Vercel이 2분 안에 다시 빌드합니다. 현장에서 노트북을 만질 수 있으면 `ralph/loop.log`와 `ralph/.loop/state.json`이 더 자세합니다. [상태판](https://g2-cut-tagger-status.vercel.app)

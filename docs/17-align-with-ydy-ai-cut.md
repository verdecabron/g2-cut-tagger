# 컷 태거와 ydy-ai-cut 맞추기

12/14 밤. 현준 님께 묻는 대신, 이미 Claude가 돌리는 AI 1차 편집(`~/.claude/skills/ydy-ai-cut`, 갈로아 2편 11/26·장홍제 술편 12/7 실측)이 어디서 사람 판단을 받는지 읽고 태거 산출물이 그 자리에 바로 들어가는지 확인했습니다.

## 1. ydy-ai-cut에서 사람이 판단하는 자리

| 단계 | 사람이 하는 일 | 파일 | 실측 |
| --- | --- | --- | --- |
| 2. 블록 결정 | 30초 묶음 전사를 끝까지 읽고 블록마다 keep·cut·maybe·marker와 이유를 적습니다. 재촬영과 잡담은 cut입니다. | `blocks.json` `{do, a, b, why, exact}` (a·b는 A캠 원본 초) | 장홍제: 9장 그룹, 블록마다 `why`에 b02·h1 같은 전사 블록 번호 |
| 2-2. 오프닝·쿨오픈 | 재촬영 자동 규칙이 게스트 소개를 지운 사고(11/27) 뒤로 처음 2분은 사람이 읽고, 쿨오픈 문장도 사람이 고릅니다. | `blocks.json`의 `do: coldopen`, `hooks.json` | 장홍제 훅 2개는 녹화 40분·43분 지점에서 사람이 골랐습니다 |
| 5-1. 스토리보드 | 강조 글자·질문 카드·자료 자리·모션을 한 파일에서 유지·수정·폐기합니다. | `storyboard.json` `{id, kind(emph·q·asset·product·motion), out_a, out_b, text, why, keep}` | 허브 AI 작업 보드와 같은 규격 |
| 마커 | 챕터·재촬영·검토·확인 네 종류를 시퀀스에 꽂습니다. | `cutlist.json` markers, `xmeml --markers` | |

사람 판단 중 가장 느린 것은 2번입니다. 39분 전사를 에이전트가 끝까지 읽고 블록을 적어야 그다음 컷·카메라·자막이 돌아갑니다. 그리고 그 판단이 틀리면(소개 삭제, 본론부터 시작) 위에 얹은 것을 다시 맞춥니다. 갈로아 2편 40.8시간의 자막 33%·훅 19%가 그 재작업이었습니다.

## 2. 태거 태그가 그 자리에 들어가는가

| 태거 | ydy-ai-cut | 들어가나 | 메모 |
| --- | --- | --- | --- |
| TAKE(아래로 쓸기) | 블록 경계 후보 `a` | 됩니다 | `exact: false`로 넘겨 cutlist의 R12 문장 경계 스냅에 맡깁니다. TAKE는 말 중간에 눌릴 수 있습니다. |
| PICK(한 번 누르기) | 고른 테이크 `do: keep`, 같은 장면의 다른 테이크 `do: cut` + 재촬영 마커 | 됩니다 | cutlist의 재촬영 정규식("다시 할게요")을 대신합니다. 11/27 소개 삭제 사고가 생긴 자리입니다. |
| PICK 없이 장면이 끝남 | `do: maybe` + 검토 마커 | 됩니다 | 편집자가 고릅니다. |
| POINT 훅(위로 쓸기, 용어 없음) | `do: coldopen` 블록, `hooks.json`의 text | 됩니다 | 2-2가 "쿨오픈은 사람이 고른다"고 못 박은 그 판단을 말한 순간에 받습니다. 구간은 POINT 시각이 든 전사 문장입니다(shotlog가 이미 적습니다). |
| POINT 용어(위로 쓸기, 용어 있음) | `storyboard.json` kind q 또는 용어 카드 항목, 확인 마커 | 됩니다 | 풀어 말한 테이크 시각이 같이 가므로 카드를 둘 자리가 정해집니다. |
| scenes.txt S1~S5 | `blocks_groups.json`의 chapter와 챕터 마커, `--extra` 소제목 | 됩니다 | 장면 이름이 곧 장 제목입니다. |
| 풀었나 판정(9번) | 없음 | 새로 더합니다 | 용어 카드를 만들지, 다시 찍을지의 근거가 됩니다. |

## 3. 안 맞는 것 셋

1. 시간축. 태거의 초는 첫 TAKE(t0) 기준이고 ydy-ai-cut은 A캠 파일 시작 기준입니다. 내일 데모는 오디오가 t0에서 시작하므로 0입니다. 다음 주에는 릴레이가 마이크 소리를 wav로 남기고 `sync_cams.py A.wav tagger.wav`로 오프셋을 재면 됩니다(캠 싱크와 같은 상관 계산). tags.json에 `cam_offset_sec`(기본 0) 자리를 지금 둡니다.
2. 마커 이름. 태거는 PICK·POINT·TAKE를 이름으로 쓰고 ydy-ai-cut은 챕터·재촬영·검토·확인입니다. 태거 마커의 comment 앞에 ydy-ai-cut 종류를 붙입니다. 안 고른 TAKE는 "재촬영", PICK 없는 장면은 "검토", POINT는 "확인", 장면 첫 TAKE는 "챕터"입니다.
3. 순서 바꾸기. 장홍제 12/3 스토리보드는 4장 끝 블록을 2장 뒤로 옮겼습니다. 태거는 찍은 순서만 압니다. 이것은 태거가 맡지 않고 storyboard.json에서 사람이 합니다.

## 4. 그래서 1판 가편집은

촬영이 끝나면 tags.json을 `blocks_groups.json`으로 바꾸는 변환기(`tags2blocks.py`, 다음 주)가 2번을 대신하고, 그 뒤는 ydy-ai-cut 그대로입니다(cutlist → cams → xmeml → overlays → storyboard). 전사 39분을 에이전트가 읽는 시간과 그 판단이 틀려 다시 맞추는 시간이 빠집니다. 태거가 바꾸는 것은 ydy-ai-cut의 입력 한 파일이고, 나머지 파이프라인과 현준 님 도구(YDYCUT·YDYPOINT·YDYMOTION)는 그대로 씁니다.

내일(12/15) 바꿀 것은 둘뿐입니다. tags.json에 `cam_offset_sec`, markers.xml comment에 ydy-ai-cut 마커 종류. 둘 다 fix_plan 2번 항목에 적었습니다.

# 제출 영상 틀 (1분 이하, 자막만)

포스터와 별개로 올리는 선택 제출물입니다. 글자 카드와 Premiere 틀은 미리 만들어 두고, 당일에는 클립 셋만 V2에 놓습니다. 클립이 하나라도 못 들어가면 그 자리 카드가 그대로 남아 영상은 여전히 완성본입니다.

| 구간 | 내용 | V1 (미리 있음) | V2 (당일 드롭) |
| --- | --- | --- | --- |
| 0~8초 | 문제. 40.8시간, 자르기 7%, 다시 맞추기 52% | cards/1-problem.png | 없음 |
| 8~22초 | 촬영장 제스처 TAKE·PICK·POINT | cards/2-slot-set.png | 폰으로 찍은 안경·손 + 시뮬레이터 녹화 |
| 22~36초 | 용어 되묻기 | cards/3-slot-term.png | 호스트 화면 + 릴레이 로그 녹화 |
| 36~50초 | Premiere 마커 | cards/4-slot-premiere.png | 가져오기 화면 녹화 |
| 50~60초 | 끝 카드, 저장소 주소, 상황판 QR | cards/5-end.png | 없음 |

## 다시 만들기

```bash
node rehearsal/video/build-cards.mjs       # 카드 다섯 장 PNG (헤드리스 Chrome)
node rehearsal/video/build-sequence.mjs    # submit-video.xml (59.94, 60초, 슬롯 마커)
```

## 당일 순서

1. 13:30 실물 G2를 받으면 1분 제스처 확인 뒤 폰으로 안경과 손을 가로로 20초 찍는다.
2. 14:30 STOP 뒤 리허설을 돌리면서 `rehearsal/video/record.sh 45`로 화면을 녹화한다. 시뮬레이터 화면과 릴레이 터미널을 한 화면에 두고 돌린다. Premiere 가져오기도 같은 방법으로 한 번 더 녹화한다.
3. 14:50 Premiere 2027에서 파일 > 가져오기로 `submit-video.xml`을 연다. 59.94 시퀀스에 카드 다섯 장과 슬롯 마커가 생긴다. `captions.srt`를 가져와 시퀀스에 놓으면 자막 트랙이 된다. 클립 셋을 V2의 마커 자리에 놓고 길이만 맞춘다. 음악은 넣지 않는다.
4. 15:05 H.264 1080p로 내보내고 성민 계정 YouTube에 일부 공개로 올린다. 링크를 제출 폼 영상 칸에 넣는다.
5. 15:15 영상이 늦으면 포스터만 낸다.

XML 구조는 12/14 Premiere 2027에서 왕복 확인한 `demo/premiere-roundtrip/tagger-markers-sample.xml`과 같은 틀이고, 정지 이미지 클립은 당일 14:50 가져오기에서 처음 확인한다. 안 열리면 카드 PNG 다섯 장을 손으로 타임라인에 놓는다(8·14·14·14·10초).

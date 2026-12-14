# 포스터 초안

제출용은 `poster-retro-draft.png`로 확정했습니다(12/14 밤). 둘 다 1920×1080이고 HTML을 고친 뒤 아래 명령으로 다시 렌더합니다.

- `poster-retro-draft.png` ← `poster-retro.html`: Codex가 12/14 오후 만든 복고풍 포스터(`codex/retro-desk-glasses.png`)를 왼쪽에 그대로 두고 오른쪽에 컷 태거 문안을 같은 결로 붙인 것.
- `poster-draft.png` ← `poster.html`: 어두운 바탕에 안경 화면 모형을 넣은 것.

`codex/` 에는 Codex 결과 두 장(안경 있음·없음)과 12/12 카톡으로 받은 전화기 원본이 있습니다.

```bash
cd ~/samdu34/g2-hackathon/rehearsal/poster && "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --headless=new --disable-gpu --hide-scrollbars --window-size=1920,1080 --force-device-scale-factor=1 --screenshot="$PWD/poster-retro-draft.png" "file://$PWD/poster-retro.html"
```

문안 원본은 `../POSTER-tagger.md`입니다.


12/14 밤 두 번째 확정: 왼쪽 그림을 `codex/retro-noedit-lobster.png`(無편집·가재, ChatGPT 이미지 12/14 20:10)로 바꾸고 오른쪽 문안을 「구성 판단을 촬영장에서 잠근다」와 기기 기반 제스처(누르기·위로·아래로)로 고쳤습니다. 근거는 `docs/15-gestures-and-goal.html`입니다.

- v4(12/14 20:40): 흐름 칩 줄을 「오늘 12/15 PD 모드 · 다음 주 호스트 모드 · 그 뒤 편집」 세 칸 띠로 바꿈(docs/18 로드맵). 제출은 jpg(0.67MB).

- v7(12/14 21:00): 바깥 독자 기준 문안. 제목 「찍으면서 고른다.」, 띠에 제품 이름, 설명에서 회차 이름 제거. anim/ 에 無뚝뚝→無편집 전환(WebP 0.83MB, MP4 14.7초). 제출 형식은 JPG·PNG·WebP라 GIF 불가.

- 제출 확정(12/14 21:05): `poster-submit.webp` 애니메이션 WebP 1.47MB, 20프레임, 無편집 5초 → 無뚝뚝 2.5초 → 無편집. 예비는 `poster-retro-draft.jpg`. 다시 만들기: 이 README 위의 v7 절차로 PNG 렌더 뒤 anim 스크립트(fix_plan 14:45 참고).
- v8(12/14 21:15): 제목 한 줄, 아래 요소 확대(큰 문장 50px·설명 26px·카드 36px·띠 22px). WebP 다시 생성.
- v9(12/14 21:55): 본문·띠 문장 매끄럽게(설명 4줄, 띠 3줄). WebP·JPG 재생성.

- v10(12/14 밤): 역할 목표 분리에 맞춰 문안 수정. 설명문의 용어 문장을 호스트 안경으로, 띠 둘째 칸을 「오늘 12/15 · 호스트 모드」로. 정지 이미지와 `poster-submit.webp`(13프레임, 1.55MB, 無편집 5초 → 교차 0.5초 → 無뚝뚝 2.5초 → 교차)를 다시 만들었다. Pillow는 CLT python3에 있다.
- v11(12/14 밤): 오른쪽 아래에 상황판 QR(`status-qr.svg`, https://g2-cut-tagger-status.vercel.app, npx 캐시의 qrcode 패키지로 생성)과 「루프 상황판 · 실시간」 캡션. 작은 글 폭 850px. PNG·JPG·WebP 재생성. WebP의 둘째 그림은 여전히 `poster-draft.png`(어두운 초안)라 안경 화면 모형이 지금 사양(호스트/PD 분리)과 다르다.
- v12(12/14 밤): 호스트 입력을 다시(TAKE)·다음 질문(NEXT) 둘로 확정. 복고 포스터 띠 둘째 칸에 「손은 다시·다음 둘뿐」, 어두운 초안(`poster.html`, WebP 둘째 그림)의 안경 모형을 호스트 화면(질문·풀이·판정)으로, 제스처 카드를 다시·다음·PICK·POINT(PD만)로 고침. PNG·JPG·WebP 재생성.

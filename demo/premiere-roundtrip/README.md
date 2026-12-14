# Premiere 마커 왕복 증거 (2026-12-14, Premiere Pro 2027)

- `tagger-markers-sample.csv`: 컷 태거가 쓰는 CSV. 파일 > 가져오기로 넣으면 프로젝트 항목(0.00 fps)으로만 들어오고 마커가 되지 않습니다. Premiere에는 CSV 마커 가져오기가 없습니다.
- `tagger-markers-sample.xml`: 같은 마커 셋을 FCP XML 시퀀스로 쓴 것. timebase 60, ntsc TRUE, 마커 프레임 2712·3123·4200. 파일 > 가져오기로 넣으면 59.94 시퀀스가 마커와 함께 생깁니다.
- `tagger-markers-reexport.csv`: 그 시퀀스를 Premiere가 다시 내보낸 CSV. 드롭프레임 표기 00;00;45;12 · 00;00;52;03 · 00;01;10;04 를 프레임으로 되돌리면 2712·3123·4200으로 보낸 값과 같습니다. BOM 있는 UTF-8, 헤더는 한국어.
- `../premiere-marker-export.csv`: Premiere가 손으로 찍은 마커를 내보낸 원본 형식 견본.

// 제출 영상 Premiere 틀. 59.94 시퀀스(timebase 60, ntsc TRUE) 60초에 카드 다섯 장과 빈 V2 트랙, 슬롯 마커를 넣습니다.
// 사용: node rehearsal/video/build-sequence.mjs  →  rehearsal/video/submit-video.xml (파일 > 가져오기)
import { writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const frame = sec => Math.round(sec * 60000 / 1001);
const rate = '<rate><timebase>60</timebase><ntsc>TRUE</ntsc></rate>';
const slots = [
  { card: '1-problem',      from: 0,  to: 8,  marker: '카드 1 · 문제. 그대로 둔다' },
  { card: '2-slot-set',     from: 8,  to: 22, marker: '클립 2 자리 · 촬영장 제스처. V2에 폰 영상+시뮬레이터 녹화를 놓는다' },
  { card: '3-slot-term',    from: 22, to: 36, marker: '클립 3 자리 · 용어 되묻기. V2에 호스트 화면+릴레이 로그 녹화를 놓는다' },
  { card: '4-slot-premiere',from: 36, to: 50, marker: '클립 4 자리 · Premiere 마커. V2에 가져오기 화면 녹화를 놓는다' },
  { card: '5-end',          from: 50, to: 60, marker: '카드 5 · 끝. 그대로 둔다' },
];
const total = frame(60);
const clips = slots.map((s, i) => {
  const file = resolve(here, 'cards', `${s.card}.png`);
  return `     <clipitem id="card-${i + 1}">
      <name>${s.card}.png</name><enabled>TRUE</enabled>
      <duration>108000</duration>
      ${rate}
      <start>${frame(s.from)}</start><end>${frame(s.to)}</end>
      <in>0</in><out>${frame(s.to) - frame(s.from)}</out>
      <file id="file-card-${i + 1}">
       <name>${s.card}.png</name>
       <pathurl>file://${file}</pathurl>
       ${rate}
       <duration>108000</duration>
       <media><video><samplecharacteristics><width>1920</width><height>1080</height></samplecharacteristics></video></media>
      </file>
      <sourcetrack><mediatype>video</mediatype><trackindex>1</trackindex></sourcetrack>
     </clipitem>`;
}).join('\n');
const markers = slots.map(s => `  <marker><name>${s.marker}</name><comment>${s.from}~${s.to}초</comment><in>${frame(s.from)}</in><out>-1</out></marker>`).join('\n');

const xml = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE xmeml>
<xmeml version="5">
 <sequence id="cut-tagger-submit-video">
  <name>cut-tagger-submit-video</name>
  <duration>${total}</duration>
  ${rate}
  <media>
   <video>
    <format><samplecharacteristics><width>1920</width><height>1080</height>${rate}</samplecharacteristics></format>
    <track>
${clips}
    </track>
    <track>
    </track>
   </video>
   <audio>
    <track>
    </track>
   </audio>
  </media>
${markers}
 </sequence>
</xmeml>
`;
writeFileSync(resolve(here, 'submit-video.xml'), xml);
console.log('submit-video.xml', total, '프레임');

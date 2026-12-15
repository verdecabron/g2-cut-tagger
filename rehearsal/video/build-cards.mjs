// 제출 영상의 글자 카드 다섯 장을 1920×1080 PNG로 렌더합니다.
// 사용: node rehearsal/video/build-cards.mjs   (헤드리스 Chrome 사용, 포스터와 같은 방법)
import { writeFileSync, mkdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const out = resolve(here, 'cards');
mkdirSync(out, { recursive: true });
const chrome = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';

const css = `
html,body{margin:0;width:1920px;height:1080px;font-family:"Apple SD Gothic Neo","Pretendard","Noto Sans KR",sans-serif;-webkit-font-smoothing:antialiased;color:#1d1a16}
.page{position:relative;width:1920px;height:1080px;overflow:hidden;background:
  repeating-linear-gradient(0deg, rgba(0,0,0,.025) 0 2px, rgba(0,0,0,0) 2px 5px),
  radial-gradient(1400px 900px at 30% 40%, #f3e9d2 0%, #e9dcc0 60%, #dccda9 100%)}
.bar{position:absolute;left:0;top:0;width:14px;height:1080px;background:#b92a24}
.tag{position:absolute;left:140px;top:110px;background:#b92a24;color:#f6ecd4;font-weight:800;font-size:34px;letter-spacing:.06em;padding:12px 34px;clip-path:polygon(0 50%,22px 0,calc(100% - 22px) 0,100% 50%,calc(100% - 22px) 100%,22px 100%)}
.big{position:absolute;left:140px;top:250px;font-size:230px;font-weight:900;letter-spacing:-.05em;line-height:1}
.big small{font-size:90px;letter-spacing:-.02em;margin-left:14px}
.rows{position:absolute;left:140px;top:560px;width:1640px}
.row{display:grid;grid-template-columns:420px 1fr;align-items:center;gap:30px;margin-bottom:34px}
.row b{font-size:64px;font-weight:900;color:#b92a24;text-align:right}
.row .track{height:58px;background:#f6ecd4;border:3px solid #1d1a16;box-shadow:6px 6px 0 #b92a24;position:relative}
.row .track i{position:absolute;left:0;top:0;bottom:0;background:#1d1a16}
.row span{grid-column:2;font-size:30px;color:#3a332b;margin-top:-20px}
.foot{position:absolute;left:140px;top:930px;font-size:40px;font-weight:800}
.foot em{font-style:normal;background:linear-gradient(transparent 55%, rgba(185,42,36,.28) 55%)}
.slot h1{position:absolute;left:140px;top:300px;margin:0;font-size:150px;font-weight:900;letter-spacing:-.04em;line-height:1.05}
.slot h1 span{color:#b92a24}
.slot p{position:absolute;left:140px;top:560px;width:1600px;font-size:46px;line-height:1.45;color:#3a332b;margin:0}
.slot .note{position:absolute;left:140px;top:890px;font-size:26px;color:#5a5044;border:2px dashed #5a5044;padding:12px 20px}
.end h1{position:absolute;left:140px;top:250px;margin:0;font-size:200px;font-weight:900;letter-spacing:-.05em;line-height:1}
.end h1 span{color:#b92a24}
.end .rule{position:absolute;left:140px;top:520px;width:1640px;border-top:5px double #b92a24}
.end .sub{position:absolute;left:140px;top:560px;font-size:54px;font-weight:800}
.end .big2{position:absolute;left:140px;top:660px;display:inline-block;background:#1d1a16;color:#f6ecd4;font-size:40px;font-weight:700;padding:16px 30px;line-height:1.4}
.end .link{position:absolute;left:140px;top:880px;font-size:44px;font-weight:700;color:#1d1a16;letter-spacing:.01em}
.end .qr{position:absolute;right:140px;top:620px;width:260px;text-align:center}
.end .qr img{display:block;width:260px;height:260px;background:#f6ecd4;border:3px solid #1d1a16;padding:8px;box-sizing:border-box}
.end .qr span{display:block;margin-top:8px;font-size:24px;font-weight:700}
`;

const page = body => `<!DOCTYPE html><html lang="ko"><head><meta charset="utf-8"><style>${css}</style></head><body><div class="page"><div class="bar"></div>${body}</div></body></html>`;

const cards = {
  '1-problem': page(`
    <div class="tag">건강 유튜브 한 편을 AI로 편집하는 데</div>
    <div class="big">40.8<small>시간</small></div>
    <div class="rows">
      <div class="row"><b>7%</b><div class="track"><i style="width:7%"></i></div><span>자르는 시간</span></div>
      <div class="row"><b>52%</b><div class="track"><i style="width:52%"></i></div><span>촬영 뒤 바뀐 구성에 자막 33%와 훅 19%를 다시 맞춘 시간</span></div>
    </div>
    <div class="foot"><em>판단이 늦어서 생긴 시간이다. 그래서 판단을 촬영장으로 가져온다.</em></div>`),
  '2-slot-set': page(`<div class="slot">
    <h1>촬영장에서 <span>찍는다.</span></h1>
    <p>호스트가 말하는 동안 PD가 안경 다리로 남긴다.<br>아래로 쓸기 TAKE · 한 번 누르기 PICK · 위로 쓸기 POINT</p>
    <div class="note">클립 2 자리 · 8~22초 · 폰으로 찍은 안경과 손 + 시뮬레이터 화면 녹화. 이 카드는 클립이 없을 때만 남긴다.</div></div>`),
  '3-slot-term': page(`<div class="slot">
    <h1>어려운 말은 <span>그 자리에서.</span></h1>
    <p>전사에서 「아세트알데하이드」가 잡히면 말하는 사람 안경에 풀이가 뜬다.<br>호스트는 「그럼 덜 취하나요?」로 다시 묻는다.</p>
    <div class="note">클립 3 자리 · 22~36초 · 시뮬레이터 호스트 화면 + 릴레이 로그의 POINT(term) 줄. 이 카드는 클립이 없을 때만 남긴다.</div></div>`),
  '4-slot-premiere': page(`<div class="slot">
    <h1>촬영이 끝나면 <span>1판이 있다.</span></h1>
    <p>/stop 한 번에 markers.xml · markers.csv · shotlog.md.<br>Premiere에 가져오면 마커가 프레임 자리에 꽂힌다.</p>
    <div class="note">클립 4 자리 · 36~50초 · Premiere 가져오기 화면 녹화. 이 카드는 클립이 없을 때만 남긴다.</div></div>`),
  '5-end': page(`<div class="end">
    <h1>찍으면서 <span>고른다.</span></h1>
    <div class="rule"></div>
    <div class="sub">컷 태거 · Even Realities G2 · 약들약 촬영장</div>
    <div class="big2">Codex 랄프 루프가 항목 9개를 한 바퀴에 하나씩, Claude가 바퀴마다 검토.</div>
    <div class="link">github.com/verdecabron/g2-cut-tagger</div>
    <div class="qr"><img src="../../poster/status-qr.svg"><span>루프 상황판</span></div></div>`),
};

for (const [name, html] of Object.entries(cards)) {
  const htmlPath = resolve(out, `${name}.html`);
  const pngPath = resolve(out, `${name}.png`);
  writeFileSync(htmlPath, html);
  execFileSync(chrome, ['--headless=new', '--disable-gpu', '--hide-scrollbars', '--window-size=1920,1080',
    '--force-device-scale-factor=1', `--screenshot=${pngPath}`, `file://${htmlPath}`], { stdio: 'ignore' });
  console.log('렌더', pngPath);
}

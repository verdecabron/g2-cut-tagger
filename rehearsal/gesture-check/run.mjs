#!/usr/bin/env node
// 실물 G2 1분 제스처 확인. 안경에 글 한 줄만 띄우고 아래로 쓸기(TAKE)·한 번 탭(PICK)·위로 쓸기(POINT)가
// 각각 어떤 eventType으로 오는지 stdout에 한 줄씩 찍는다. 목록 UI를 쓰지 않으므로 쓸기가 앱까지 온다.
// 탭은 eventType 없이(undefined) 올 수 있어 `?? CLICK_EVENT`로 받는다(docs/14, 확정 사양).
//
//   node rehearsal/gesture-check/run.mjs            # 0.0.0.0:5174 에 띄우고 evenhub qr 명령을 출력
//   node rehearsal/gesture-check/run.mjs --sim      # 공식 시뮬레이터를 띄워 자동 입력 down·click·up 을 보내고 판정
import { createServer } from 'node:http';
import { once } from 'node:events';
import { spawn, execSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

const sim = process.argv.includes('--sim');
const app = fileURLToPath(new URL('../../app/', import.meta.url));
const require = createRequire(join(app, 'package.json'));
const { build } = require('esbuild');
const { outputFiles: [adapter] } = await build({ bundle: true, write: false, platform: 'browser',
  stdin: { resolveDir: app, contents: `
    import { CreateStartUpPageContainer, OsEventTypeList, TextContainerProperty, TextContainerUpgrade, waitForEvenAppBridge } from '@evenrealities/even_hub_sdk';
    (async () => {
      const bridge = await waitForEvenAppBridge();
      const box = { containerID: 1, containerName: 'gesture-check' };
      const result = await bridge.createStartUpPageContainer(new CreateStartUpPageContainer({
        containerTotalNum: 1, textObject: [new TextContainerProperty({
          ...box, xPosition: 24, yPosition: 118, width: 528, height: 52, paddingLength: 4,
          content: '아래로 쓸기 · 탭 · 위로 쓸기', isEventCapture: 1
        })]
      }));
      if (result !== 0) throw new Error('startup code ' + result);
      const name = { [OsEventTypeList.SCROLL_BOTTOM_EVENT]: 'TAKE', [OsEventTypeList.CLICK_EVENT]: 'PICK', [OsEventTypeList.SCROLL_TOP_EVENT]: 'POINT' };
      let n = 0;
      bridge.onEvenHubEvent(({ sysEvent, textEvent }) => {
        const event = sysEvent || textEvent;
        if (!event) return;
        const raw = event.eventType;
        const type = raw ?? OsEventTypeList.CLICK_EVENT;
        const tag = name[type] || ('OTHER ' + type);
        n += 1;
        void fetch('/event', { method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ n, tag, raw: raw === undefined ? 'undefined' : raw, sentMs: performance.now() }) });
        void bridge.textContainerUpgrade(new TextContainerUpgrade({ ...box, content: n + ' ' + tag + ' (eventType ' + (raw === undefined ? '없음' : raw) + ')' }));
      });
      await fetch('/ready', { method: 'POST' });
    })().catch(error => { document.body.textContent = error.message; });
  ` } });

let ready = false;
const seen = [];
const server = createServer((req, res) => {
  if (req.method === 'POST' && req.url === '/ready') { ready = true; console.log('안경 페이지 준비됨'); res.writeHead(204).end(); return; }
  if (req.method === 'POST' && req.url === '/event') {
    let body = ''; req.on('data', c => body += c); req.on('end', () => {
      const e = JSON.parse(body); seen.push(e);
      console.log(`${new Date().toISOString().slice(11, 23)} #${e.n} ${e.tag}  eventType=${e.raw}`);
      res.writeHead(204).end();
    }); return;
  }
  if (req.method === 'GET' && req.url === '/') { res.writeHead(200, { 'Content-Type': 'text/html' }).end('<!doctype html><title>gesture check</title><script defer src="/adapter.js"></script>'); return; }
  if (req.method === 'GET' && req.url === '/adapter.js') { res.writeHead(200, { 'Content-Type': 'text/javascript' }).end(adapter.contents); return; }
  res.writeHead(404).end();
});

if (!sim) {
  await once(server.listen(5174, '0.0.0.0'), 'listening');
  let ip = '127.0.0.1'; try { ip = execSync('ipconfig getifaddr en0').toString().trim() || ip; } catch {}
  console.log(`서버 http://${ip}:5174/  (안경에 띄우기: evenhub qr --url "http://${ip}:5174/")`);
  console.log('안경에서 아래로 쓸기, 한 번 탭, 위로 쓸기를 한 번씩. 기대: TAKE, PICK(eventType=undefined 또는 0), POINT 한 줄씩. Ctrl-C로 끝.');
} else {
  await once(server.listen(0, '127.0.0.1'), 'listening');
  const url = 'http://127.0.0.1:' + server.address().port + '/';
  const apiPort = 9931;
  const simulator = spawn('evenhub-simulator', [url, '--automation-port', String(apiPort)], { stdio: 'ignore' });
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  try {
    for (let i = 0; i < 300 && !ready; i++) await sleep(50);
    if (!ready) throw new Error('시뮬레이터에서 페이지가 준비되지 않았습니다');
    await sleep(500);
    for (const action of ['down', 'click', 'up']) {
      const r = await fetch(`http://127.0.0.1:${apiPort}/api/input`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action }) });
      if (!r.ok) throw new Error('자동 입력 실패 ' + action);
      await sleep(700);
    }
    const tags = seen.map(e => e.tag).join(' ');
    const ok = tags === 'TAKE PICK POINT';
    console.log(ok ? 'PASS down→TAKE, click→PICK, up→POINT 각 1건' : 'FAIL 받은 순서: ' + (tags || '(없음)'));
    process.exitCode = ok ? 0 : 1;
  } finally { simulator.kill(); server.close(); }
}

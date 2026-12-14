import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { readFile, writeFile } from 'node:fs/promises';
import { once } from 'node:events';
import { fileURLToPath } from 'node:url';
import { setTimeout as sleep } from 'node:timers/promises';
import { build } from '../../app/node_modules/esbuild/lib/main.js';

const verify = process.argv.includes('--verify');
const quick = process.argv.includes('--quick');
const source = file => new URL(file, import.meta.url);
const { outputFiles } = await build({
  entryPoints: [fileURLToPath(source('simulator-bridge.js'))],
  nodePaths: [fileURLToPath(source('../../app/node_modules'))],
  bundle: true, format: 'esm', platform: 'browser', write: false,
});
const html = (await readFile(source('demo.html'), 'utf8')).replace(
  '</body>', '<script type="module" src="/bridge.js"></script></body>',
);
let fixtureClient;
const host = createServer((req, res) => {
  if (req.url === '/bridge.js') {
    res.writeHead(200, { 'Content-Type': 'text/javascript; charset=utf-8' });
    res.end(outputFiles[0].text);
  } else if (req.url === '/fixture' && verify) {
    res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache' });
    res.flushHeaders();
    fixtureClient = res;
  } else if (req.url === '/' || req.url === '/?verify') {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(html);
  } else {
    res.writeHead(404).end();
  }
});
const randomPort = async server => {
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  return server.address().port;
};
const port = await randomPort(host);
const reservation = createServer();
const automationPort = await randomPort(reservation);
await new Promise(resolve => reservation.close(resolve));
const simulator = spawn('evenhub-simulator', [
  'http://127.0.0.1:' + port + (verify ? '/?verify' : '/'),
  '--automation-port', String(automationPort),
], { stdio: ['ignore', 'ignore', 'pipe'] });
let simError;
let stderr = '';
simulator.on('error', error => { simError = error; });
simulator.stderr.on('data', chunk => { stderr = (stderr + chunk).slice(-1000); });
const base = 'http://127.0.0.1:' + automationPort;
const get = async (path, options) => {
  const response = await fetch(base + path, { ...options, signal: AbortSignal.timeout(2500) });
  if (!response.ok) throw new Error(path + ' returned ' + response.status);
  return response;
};
async function until(check, label) {
  const deadline = Date.now() + 12_000;
  for (;;) {
    if (simError) throw simError;
    assert.equal(simulator.exitCode, null, '시뮬레이터 종료 ' + stderr);
    const value = await check().catch(() => null);
    if (value) return value;
    if (Date.now() >= deadline) throw new Error(label + ' · ' + stderr);
    await sleep(80);
  }
}
const logs = async () => (await (await get('/api/console')).json()).entries;
const frame = async () => Buffer.from(await (await get('/api/screenshot/glasses')).arrayBuffer());
const tap = async () => assert.equal((await (await get('/api/input', {
  method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{"action":"click"}',
})).json()).ok, true);

async function waitForWrite(step, line, after) {
  return until(async () => {
    for (const entry of await logs()) {
      const data = entry.message.match(/MUD_FRAME (\{.*\})/)?.[1];
      if (entry.id <= after || !data) continue;
      const payload = JSON.parse(data);
      if (payload.step === step && payload.line === line && payload.mirror === line) return entry.id;
    }
    return null;
  }, 'G2 표시 및 미러 확인 실패 · ' + step + ' · ' + line);
}

async function playback() {
  await until(async () => fixtureClient && (await logs()).some(entry => entry.message.includes('MUD_SERVICE_READY')), 'G2 준비 실패');
  const cases = JSON.parse(await readFile(source('service-cases.json'), 'utf8'));
  if (quick) cases.push(...JSON.parse(await readFile(source('service-edges.json'), 'utf8')));
  const started = performance.now();
  const blank = await frame();
  assert.deepEqual([blank.readUInt32BE(16), blank.readUInt32BE(20)], [576, 288]);
  const rows = [];
  let step = 0;
  let lastLog = -1;

  async function change(state) {
    ++step;
    fixtureClient.write('data: ' + JSON.stringify({ ...state, step }) + '\n\n');
    lastLog = await waitForWrite(step, '', lastLog);
    await until(async () => (await frame()).equals(blank), '입력 변경 또는 초기화 뒤 렌즈 잔상');
  }

  for (const [index, entry] of cases.entries()) {
    if (index > 0 && index % 4 === 0) {
      await change({ reset: true });
      await sleep(quick ? 200 : 31_000);
      assert.ok((await frame()).equals(blank), '대화 사이 침묵에 렌즈가 켜짐');
    }
    await change({ text: entry.text });
    await sleep(quick ? 120 : 20_000);
    assert.ok((await frame()).equals(blank), '탭 전에 렌즈가 켜짐 · ' + entry.id);

    const tappedAt = performance.now();
    await tap();
    lastLog = await waitForWrite(step, entry.line, lastLog);
    const shown = await until(async () => {
      const image = await frame();
      return image.equals(blank) === (entry.line === '') ? image : null;
    }, '탭 뒤 픽셀 불일치 · ' + entry.id);
    const tapToFrameMs = Math.round(performance.now() - tappedAt);
    await tap();
    lastLog = await waitForWrite(step, entry.line, lastLog);
    assert.ok((await frame()).equals(shown), '반복 탭 픽셀 불일치 · ' + entry.id);
    rows.push({ id: entry.id, line: entry.line, tapToFrameMs });
    if (entry.id === 'commute' && !quick) {
      await writeFile(source('g2-before.png'), blank);
      await writeFile(source('g2-after.png'), shown);
    }
    console.log(entry.id + ' · ' + (entry.line || '빈 화면'));
  }
  await change({ reset: true });
  const report = { officialSimulator: true, runtimeSeconds: Math.round((performance.now() - started) / 1000), rows };
  await writeFile(source(quick ? 'g2-quick-results.json' : 'g2-results.json'), JSON.stringify(report, null, 2) + '\n');
  console.log(JSON.stringify(report));
}

try {
  if (verify) await playback();
  else {
    console.log('공식 G2 시뮬레이터 로컬 리허설 · Ctrl-C로 종료');
    await Promise.race([once(simulator, 'exit'), once(process, 'SIGINT')]);
  }
} finally {
  fixtureClient?.end();
  host.closeAllConnections();
  host.close();
  if (simulator.exitCode === null && simulator.signalCode === null && simulator.pid) {
    const exited = once(simulator, 'exit');
    simulator.kill();
    await Promise.race([exited, sleep(800)]);
    if (simulator.exitCode === null && simulator.signalCode === null) {
      simulator.kill('SIGKILL');
      await exited;
    }
  }
  simulator.stderr.destroy();
}

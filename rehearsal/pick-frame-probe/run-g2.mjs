import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { once } from 'node:events';
import { writeFile, readFile, mkdir } from 'node:fs/promises';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';

const fixtureOnly = process.argv.includes('--fixture-only');
assert.ok(fixtureOnly || process.argv.includes('--verify'), 'Use --verify or --fixture-only');
const folder = fileURLToPath(new URL('./', import.meta.url));
const output = join(folder, 'artifacts');
await mkdir(output, { recursive: true });
const video = join(output, 'synthetic.mp4');
const fps = 25;
const run = (bin, args) => execFileSync(bin, args, { maxBuffer: 8 * 1024 * 1024 });
run('ffmpeg', ['-y', '-v', 'error', '-f', 'lavfi', '-i', 'color=black:s=128x72:r=25:d=4',
  '-vf', "drawbox=color=blue:t=fill:enable='eq(n,25)',drawbox=color=white:t=fill:enable='eq(n,75)'",
  '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-output_ts_offset', '2', video]);
const pts = JSON.parse(run('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_frames',
  '-show_entries', 'frame=best_effort_timestamp_time', '-of', 'json', video])).frames;
const pixels = run('ffmpeg', ['-v', 'error', '-i', video, '-vf', 'scale=1:1,format=rgb24',
  '-threads', '1', '-f', 'rawvideo', 'pipe:1']);
assert.equal(pixels.length, pts.length * 3);
function uniqueFrame(matches) {
  const indices = pts.map((_, i) => i).filter(i => matches(...pixels.subarray(i * 3, i * 3 + 3)));
  assert.equal(indices.length, 1);
  return indices[0];
}
const slateIndex = uniqueFrame((r, g, b) => r < 32 && g < 32 && b > 200);
const targetIndex = uniqueFrame((r, g, b) => r > 235 && g > 235 && b > 235);
assert.deepEqual([slateIndex, targetIndex], [25, 75]);
const ptsAt = i => Number(pts[i].best_effort_timestamp_time);
const timelineFrame = i => Math.round((ptsAt(i) - ptsAt(0)) * fps);
const stamp = frame => [Math.floor(frame / (fps * 3600)), Math.floor(frame / (fps * 60)) % 60,
  Math.floor(frame / fps) % 60, frame % fps].map(n => String(n).padStart(2, '0')).join(':');
const expected = stamp(timelineFrame(targetIndex));
assert.equal(expected, '00:00:03:00');
const fixture = { fps, firstPts: ptsAt(0), slatePts: ptsAt(slateIndex), targetPts: ptsAt(targetIndex), slateIndex, targetIndex, expected };
console.log(JSON.stringify(fixture));
if (fixtureOnly) process.exit(0);

const app = process.env.PICK_PROBE_APP ?? fileURLToPath(new URL('../../app/', import.meta.url));
const require = createRequire(join(app, 'package.json'));
const { build } = require('esbuild');
const { outputFiles: [adapter] } = await build({ bundle: true, write: false, platform: 'browser',
  stdin: { resolveDir: app, contents: `
    import { CreateStartUpPageContainer, OsEventTypeList, TextContainerProperty, waitForEvenAppBridge } from '@evenrealities/even_hub_sdk';
    (async () => {
      const bridge = await waitForEvenAppBridge();
      const result = await bridge.createStartUpPageContainer(new CreateStartUpPageContainer({
        containerTotalNum: 1, textObject: [new TextContainerProperty({
          containerID: 1, containerName: 'pick-probe', xPosition: 24, yPosition: 118, width: 528,
          height: 52, content: 'Pick probe', isEventCapture: 1
        })]
      }));
      if (result !== 0) throw new Error('startup code ' + result);
      bridge.onEvenHubEvent(({ sysEvent, textEvent }) => {
        const event = sysEvent || textEvent;
        if (event && (event.eventType ?? OsEventTypeList.CLICK_EVENT) === OsEventTypeList.CLICK_EVENT)
          void fetch('/pick', { method: 'POST' });
      });
      await fetch('/ready', { method: 'POST' });
    })().catch(error => { document.body.textContent = error.message; });
  ` } });

let ready = false;
let slate;
const receipts = [];
const server = createServer((req, res) => {
  if (req.method === 'POST' && req.url === '/ready') {
    ready = true;
    res.writeHead(204).end();
  } else if (req.method === 'POST' && req.url === '/pick' && slate !== undefined) {
    const received = performance.now();
    const iso = new Date().toISOString();
    const frame = timelineFrame(slateIndex) + Math.floor((received - slate) * fps / 1000);
    receipts.push({ received, iso, sinceSlateMs: received - slate, frame, timecode: stamp(frame) });
    res.writeHead(204).end();
  } else if (req.method === 'GET' && req.url === '/') {
    res.writeHead(200, { 'Content-Type': 'text/html' }).end('<!doctype html><title>Pick probe</title><script defer src="/adapter.js"></script>');
  } else if (req.method === 'GET' && req.url === '/adapter.js') {
    res.writeHead(200, { 'Content-Type': 'text/javascript' }).end(adapter.contents);
  } else {
    res.writeHead(404).end();
  }
});
await once(server.listen(0, '127.0.0.1'), 'listening');
const appUrl = 'http://127.0.0.1:' + server.address().port;
const apiPort = Number(process.env.PICK_PROBE_AUTOMATION_PORT ?? 9921);
const simulator = spawn('evenhub-simulator', [appUrl, '--automation-port', String(apiPort)], { stdio: 'inherit' });
let launchFailure;
simulator.on('error', error => { launchFailure = error; });
const report = { fixture, status: 'failed' };
try {
  const deadline = performance.now() + 15000;
  while (!ready && performance.now() < deadline) {
    if (launchFailure) throw launchFailure;
    assert.equal(simulator.exitCode, null, 'Simulator exited before adapter readiness');
    await delay(50);
  }
  assert.ok(ready, 'SDK adapter did not initialize');
  slate = performance.now();
  const planned = slate + 2010;
  report.schedule = { slate, planned, slateIso: new Date().toISOString() };
  while (performance.now() < planned) await delay(Math.max(1, planned - performance.now()));
  report.schedule.sent = performance.now();
  report.schedule.sentIso = new Date().toISOString();
  const response = await fetch('http://127.0.0.1:' + apiPort + '/api/input', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{"action":"click"}',
    signal: AbortSignal.timeout(3000),
  });
  assert.ok(response.ok && (await response.json()).ok, 'Simulator did not acknowledge the click');
  await delay(750);
  assert.equal(receipts.length, 1, 'One click must produce exactly one receipt');
  const markerPath = join(output, 'markers.csv');
  const markerHeader = 'Marker Name,Description,In,Out,Duration,Marker Type';
  const markerRows = receipts.map(({ timecode }) => ['PICK', '', timecode, timecode, '00:00:00:00', 'Comment'].join(','));
  await writeFile(markerPath, [markerHeader, ...markerRows, ''].join('\n'));
  const [savedHeader, ...savedRows] = (await readFile(markerPath, 'utf8')).trimEnd().split('\n');
  assert.equal(savedHeader, markerHeader);
  assert.equal(savedRows.length, 1);
  const [name, , markIn, markOut, duration, type] = savedRows[0].split(',');
  assert.deepEqual([name, markOut, duration, type], ['PICK', markIn, '00:00:00:00', 'Comment']);
  assert.match(markIn, /^\d{2}:\d{2}:\d{2}:\d{2}$/);
  const [hours, minutes, seconds, frames] = markIn.split(':').map(Number);
  assert.ok(minutes < 60 && seconds < 60 && frames < fps);
  const csvFrame = ((hours * 60 + minutes) * 60 + seconds) * fps + frames;
  report.csv = { rowCount: savedRows.length, timecode: markIn, frame: csvFrame };
  assert.equal(csvFrame, timelineFrame(targetIndex), 'Saved marker frame differs from decoded target');
  report.status = 'passed';
} catch (error) {
  report.error = error.message;
  process.exitCode = 1;
} finally {
  report.count = receipts.length;
  report.receipts = receipts;
  const header = 'receipt_iso,receipt_monotonic_ms,since_slate_ms,frame,timecode';
  const rows = receipts.map(row => [row.iso, row.received, row.sinceSlateMs, row.frame, row.timecode].join(','));
  await writeFile(join(output, 'picks.csv'), [header, ...rows, ''].join('\n'));
  await writeFile(join(output, 'result.json'), JSON.stringify(report, null, 2) + '\n');
  console.log(JSON.stringify(report, null, 2));
  if (simulator.pid && simulator.exitCode === null && simulator.signalCode === null) {
    const exited = once(simulator, 'exit').then(() => true);
    simulator.kill();
    if (!await Promise.race([exited, delay(1000, false, { ref: false })])) {
      simulator.kill('SIGKILL');
    }
  }
  server.close();
}

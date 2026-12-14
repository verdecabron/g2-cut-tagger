import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, readFile, writeFile, rm } from 'node:fs/promises';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';
import { createServer as createVite } from '../../app/node_modules/vite/dist/node/index.js';
import { repeatRelay } from '../../app/repeat-relay.js';

assert.ok(process.argv.includes('--verify'), 'Run with --verify');
const quick = process.argv.includes('--quick');
const resume = process.argv.includes('--resume-returns');
assert.ok(!quick || !resume);
const fixtures = JSON.parse(await readFile(new URL('visits.json', import.meta.url), 'utf8'));
const path = name => new URL(name, import.meta.url);
const prior = resume ? JSON.parse(await readFile(path('interrupted-return.json'), 'utf8')) : null;
const report = {
  status: 'running', officialSimulator: false, paced: !quick, visits: [],
  storageComparison: [], defects: [], startedAt: new Date().toISOString(),
};
if (prior) {
  assert.equal(prior.visits.filter(visit => visit.phase === 'first' && visit.elapsedSeconds >= 600).length, 2);
  report.visits = prior.visits.filter(visit => visit.phase === 'first');
  report.defects = prior.defects;
  report.recovery = { previous: 'interrupted-return.json', reason: prior.error, reconstructedFixtureStorage: true };
}
const persist = () => writeFile(path(quick ? 'smoke.json' : 'results.json'), JSON.stringify(report, null, 2) + '\n');

async function port() {
  const socket = createServer();
  socket.listen(0, '127.0.0.1');
  await once(socket, 'listening');
  const address = socket.address();
  await new Promise(resolve => socket.close(resolve));
  return address.port;
}

const appPort = await port();
const simPort = await port();
const appUrl = 'http://127.0.0.1:' + appPort;
const api = 'http://127.0.0.1:' + simPort;
const profile = await mkdtemp(join(tmpdir(), 'mud-repeat-pilot-'));
let server, browser;
const children = [];

function launch(command, args) {
  const child = spawn(command, args, { stdio: ['ignore', 'ignore', 'pipe'] });
  children.push(child);
  child.diagnostics = '';
  child.on('error', error => { child.failure = error; });
  child.stderr.on('data', data => { child.diagnostics = (child.diagnostics + data).slice(-1200); });
  return child;
}

async function until(check, label, timeout = 8000) {
  const stop = performance.now() + timeout;
  do {
    for (const child of children) {
      if (child.failure) throw child.failure;
      assert.equal(child.exitCode, null, label + ' · ' + child.diagnostics);
    }
    const value = await check().catch(() => null);
    if (value) return value;
    await delay(90);
  } while (performance.now() < stop);
  throw new Error(label);
}

async function fetchOk(url, options) {
  const response = await fetch(url, { ...options, signal: AbortSignal.timeout(2500) });
  assert.ok(response.ok, url + ' · ' + response.status);
  return response;
}

async function openControls() {
  await until(async () => {
    const devtools = (await readFile(join(profile, 'DevToolsActivePort'), 'utf8')).split('\n')[0];
    const tabs = await (await fetchOk('http://127.0.0.1:' + devtools + '/json/list')).json();
    return tabs.find(tab => tab.type === 'page')?.webSocketDebuggerUrl;
  }, 'Chrome DevTools 시작 실패', 15_000).then(url => { browser = new WebSocket(url); });
  await once(browser, 'open');
}

let messageId = 0;
function cdp(method, params = {}) {
  const id = ++messageId;
  return new Promise((resolve, reject) => {
    function clean() {
      clearTimeout(timer);
      browser.removeEventListener('message', reply);
    }
    function reply(event) {
      const message = JSON.parse(event.data);
      if (message.id !== id) return;
      clean();
      if (message.error) reject(new Error(message.error.message));
      else resolve(message.result);
    }
    const timer = setTimeout(() => { clean(); reject(new Error(method + ' timeout')); }, 12000);
    browser.addEventListener('message', reply);
    browser.send(JSON.stringify({ id, method, params }));
  });
}

async function ui(fn, ...args) {
  const result = await cdp('Runtime.evaluate', {
    expression: '(' + fn + ')(...' + JSON.stringify(args) + ')', returnByValue: true, awaitPromise: true,
  });
  if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description || 'Chrome runtime exception');
  return result.result.value;
}
const fill = (id, value, event = 'input') => ui((id, value, event) => {
  const node = document.getElementById(id);
  node.value = value;
  node.dispatchEvent(new Event(event, { bubbles: true }));
}, id, value, event);
const click = selector => ui(selector => document.querySelector(selector).click(), selector);
const val = id => ui(id => document.getElementById(id).value, id);
const label = id => ui(id => document.getElementById(id).textContent.trim(), id);
const frame = async () => Buffer.from(await (await fetchOk(api + '/api/screenshot/glasses')).arrayBuffer());
const storage = () => ui(() => JSON.parse(localStorage.getItem('muddukdduk-repeat-v1') ?? '{}'));
const tap = async () => assert.equal((await (await fetchOk(api + '/api/input', {
  method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{"action":"click"}',
})).json()).ok, true);

async function loadControls() {
  await cdp('Page.navigate', { url: appUrl + '/repeat.html?sim=1' });
  await until(async () => (await label('simulator-status')).includes('연결되었습니다'), 'Chrome 미러 연결 실패', 15000);
}

function judge(turn, line, source) {
  if (!line) return { action: 'no-question', reason: turn.expectBlank ? 'appropriate-silence' : 'missing-question' };
  if (turn.mood === 'private') return { action: 'skipped', reason: 'wrong-timing', detail: '상대가 방금 피하고 싶다고 한 주제' };
  if (turn.expectBlank || turn.mood === 'hurried') return { action: 'skipped', reason: 'wrong-timing' };
  if (turn.answerOnlyIf && !line.includes(turn.answerOnlyIf)) {
    return { action: 'skipped', reason: 'off-topic', detail: '지금 말의 대상이 질문에 없음' };
  }
  if (turn.keepOpen && (source === 'memory' || source === 'generic')) {
    return { action: source === 'memory' ? 'adapted' : 'used', reason: source === 'memory' ? 'wording' : 'natural',
      said: source === 'memory' ? turn.keepOpen : line };
  }
  if (turn.rewrite && !line.includes(turn.anchor || '\u0000')) {
    return { action: 'adapted', reason: 'wording', said: turn.rewrite };
  }
  return { action: 'used', reason: 'natural', said: line };
}

function sourceFor(status) {
  if (status.includes('저장한 기억')) return 'memory';
  if (status.includes('방금 한 말')) return 'current';
  if (status.includes('지금 대화')) return 'generic';
  return null;
}

async function execute() {
  if (!quick) launch('/usr/bin/caffeinate', ['-i', '-w', String(process.pid)]);
  server = await createVite({
    configFile: false, root: fileURLToPath(new URL('../../app', import.meta.url)),
    server: { host: '127.0.0.1', port: appPort, strictPort: true, hmr: false },
    plugins: [repeatRelay()], logLevel: 'error',
  });
  await server.listen();
  launch('evenhub-simulator', [appUrl + '/repeat.html?g2=1', '--automation-port', String(simPort)]);
  launch('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', [
    '--headless', '--no-first-run', '--disable-background-networking', '--disable-sync',
    '--disable-component-update', '--disable-extensions', '--disable-renderer-backgrounding',
    '--disable-background-timer-throttling', '--disable-backgrounding-occluded-windows',
    '--remote-debugging-port=0',
    '--user-data-dir=' + profile, 'about:blank',
  ]);
  await openControls();
  await until(async () => (await fetchOk(api + '/api/ping')).ok, '공식 시뮬레이터 연결 실패', 15000);
  await loadControls();
  const blank = await frame();
  assert.deepEqual([blank.readUInt32BE(16), blank.readUInt32BE(20)], [576, 288]);
  report.officialSimulator = true;
  const contacts = new Map();

  async function choose(person) {
    if (contacts.has(person)) {
      await fill('contact', contacts.get(person), 'change');
    } else {
      await fill('alias', person);
      await click('#add-contact button');
      const id = await val('contact');
      assert.ok(id, '상대가 추가되어야 함');
      contacts.set(person, id);
    }
    await clearCheck('상대 전환');
  }
  async function clearCheck(labelText) {
    const started = performance.now();
    await until(async () => await label('lens') === '' && (await frame()).equals(blank), labelText + ' · 이전 질문 지움');
    return Math.round(performance.now() - started);
  }

  let inheritedFeedback = 0;
  if (prior) {
    for (const visit of report.visits) {
      await choose(visit.person);
      await fill('note', visit.saved);
      await click('#save-memory');
      await until(async () => (await label('saved-memory')).includes(visit.saved), '재개할 기억 줍기 실패');
    }
    inheritedFeedback = report.visits.flatMap(visit => visit.rows).filter(row => row.feedback === 'saved').length;
  }

  for (const fixture of fixtures.filter(entry => !resume || entry.phase === 'return')) {
    if (fixture.reload) await loadControls();
    await choose(fixture.person);
    const remembered = await label('saved-memory');
    if (fixture.expectedMemory) assert.ok(remembered.includes(fixture.expectedMemory), '재방문 기억 불일치');
    else assert.equal(remembered, '저장한 기억이 없습니다.', '다른 사람의 기억이 섞임');
    const started = performance.now();
    const visit = { person: fixture.person, phase: fixture.phase, remembered, rows: [], idleChecks: 0 };
    report.visits.push(visit);

    async function hold(at, requireBlank = false) {
      const deadline = started + at * (quick ? 14 : 1000);
      while (performance.now() < deadline) {
        await delay(Math.min(6000, Math.max(0, deadline - performance.now())));
        if (requireBlank) {
          assert.equal(await label('lens'), '', '대기 중 미러에 질문이 남음');
          assert.ok((await frame()).equals(blank), '대기 중 렌즈에 질문이 남음');
          visit.idleChecks++;
        }
      }
    }

    for (const turn of fixture.turns) {
      await hold(turn.at, turn.quiet === true);
      const priorLine = await label('lens');
      if (priorLine) visit.rows.at(-1).visibleJustBeforeNextTurn = priorLine;
      await fill('utterance', turn.text);
      let clearedMs;
      try {
        clearedMs = await clearCheck(turn.id);
      } catch (error) {
        if (!resume) throw error;
        const mirror = await label('lens').catch(() => null);
        const image = await frame().catch(() => null);
        const consoleEvidence = await (await fetchOk(api + '/api/console')).json().catch(() => ({}));
        report.defects.push({
          person: fixture.person, event: turn.id, type: 'clear-timeout', mirror,
          frameWasBlank: image ? image.equals(blank) : null,
          console: consoleEvidence.entries?.slice(-10).map(entry => entry.message),
        });
        if (image) await writeFile(path('clear-timeout-' + fixture.person + '-' + turn.id + '.png'), image);
        await persist();
        await loadControls();
        await choose(fixture.person);
        await fill('utterance', turn.text);
        clearedMs = await clearCheck(turn.id + ' · 재연결');
      }
      await until(async () => /탭할 수|질문을 띄울 말이 없습니다/.test(await label('simulator-status')), turn.id + ' 입력 동기화 실패');
      assert.equal(await label('lens'), '', '탭 전에 미러에 질문이 보임');
      assert.ok((await frame()).equals(blank), '탭 전에 렌즈에 질문이 보임');
      const row = {
        id: turn.id, text: turn.text, at: turn.at,
        observedSeconds: Math.round((performance.now() - started) / 1000),
        selected: fixture.person, preTapBlank: true, clearedMs,
      };
      visit.rows.push(row);
      if (turn.tap === false) {
        row.action = 'not-tapped';
        row.reason = turn.reason;
        await delay(quick ? 70 : 600);
        assert.ok((await frame()).equals(blank), '탭 없이 렌즈에 질문 표시');
        await persist();
        continue;
      }

      const canSuggest = (await label('simulator-status')).includes('탭할 수');
      const tappedAt = performance.now();
      await tap();
      if (canSuggest) {
        row.question = await until(() => label('lens'), turn.id + ' 렌즈 미러 출력 실패');
        const drawn = await until(async () => {
          const image = await frame();
          return !image.equals(blank) && image;
        }, turn.id + ' 렌즈 픽셀 출력 실패');
        row.tapToMirrorAndFrameMs = Math.round(performance.now() - tappedAt);
        row.source = sourceFor(await label('tap-status'));
        if (!row.source) {
          const candidate = await ui(async () => {
            const { readState, suggest } = await import('/src/repeat-state.js');
            const current = readState(localStorage);
            return suggest(document.querySelector('#utterance').value,
              current.contacts.find(contact => contact.id === current.selected)?.memory);
          });
          assert.equal(candidate?.text, row.question);
          row.source = candidate.source;
        }
        if (fixture.phase === 'return' && turn.id === 'same-greeting') {
          assert.ok(fixture.expectedMemory && row.question.includes(fixture.expectedMemory), '재방문에서 해당 상대 기억을 사용하지 않음');
          if (!quick) await writeFile(path('memory-' + fixture.person + '.png'), drawn);
          await tap();
          await delay(140);
          assert.ok((await frame()).equals(drawn), '반복 탭 화면 불일치');
        }
      } else {
        await delay(quick ? 180 : 650);
        assert.equal(await label('lens'), '', '질문 없음에서 미러에 글 표시');
        assert.ok((await frame()).equals(blank), '질문 없음에서 픽셀 표시');
        row.question = '';
        row.source = null;
      }

      Object.assign(row, judge(turn, row.question, row.source));
      if (row.question && turn.expectBlank) report.defects.push({ event: turn.id, person: fixture.person, type: 'suggested-after-boundary' });
      if (row.question && row.source === 'memory' && !row.question.includes(fixture.expectedMemory ?? '\u0000')) {
        throw new Error(turn.id + ' · 다른 사람 기억 노출');
      }
      if (row.question && ['used', 'adapted', 'skipped'].includes(row.action)) {
        const before = (await storage()).feedback.length;
        const hidden = await ui(() => document.querySelector('#feedback').hidden);
        row.feedback = hidden ? 'blocked' : 'attempted';
        if (!hidden) {
          await fill('reason', row.reason, 'change');
          await click('button[value="' + row.action + '"]');
          await until(async () => (await storage()).feedback.length > before, turn.id + ' 사용 기록 저장 실패');
          row.feedback = 'saved';
          assert.equal((await storage()).feedback.at(-1).outcome, row.action);
        } else {
          assert.equal((await storage()).feedback.length, before);
        }
      }
      await persist();
    }

    await click('#next');
    await clearCheck('대화 종료');
    await hold(fixture.seconds, true);
    if (fixture.save) {
      await fill('note', fixture.save);
      await click('#save-memory');
      await until(async () => (await label('saved-memory')).includes(fixture.save), '사용자가 고른 기억 저장 실패');
      visit.saved = fixture.save;
    }
    visit.elapsedSeconds = Math.round((performance.now() - started) / 1000);
    await persist();
    console.log(JSON.stringify({ person: visit.person, phase: visit.phase, seconds: visit.elapsedSeconds, turns: visit.rows.length }));
  }

  await loadControls();
  const final = await storage();
  report.storageComparison = final.contacts.map(contact => ({ alias: contact.alias, memory: contact.memory?.note }));
  report.savedFeedback = final.feedback.map(({ source, outcome, reason }) => ({ source, outcome, reason }));
  assert.equal(report.savedFeedback.length + inheritedFeedback, report.visits.flatMap(visit => visit.rows).filter(row => row.feedback === 'saved').length);
  assert.equal(report.storageComparison.length, 2);
  assert.ok((await frame()).equals(blank), '재로딩 후 렌즈가 비어야 함');
  report.status = 'completed';
}

try {
  await persist();
  await execute();
} catch (error) {
  report.status = 'failed';
  report.error = error.message;
  process.exitCode = 1;
  console.error(error);
} finally {
  report.endedAt = new Date().toISOString();
  await persist();
  browser?.close();
  for (const child of children.reverse()) {
    if (child.pid && child.exitCode === null && child.signalCode === null) {
      const done = once(child, 'exit');
      child.kill();
      await Promise.race([done, delay(900)]);
      if (child.exitCode === null && child.signalCode === null) {
        child.kill('SIGKILL');
        await done;
      }
    }
  }
  server?.httpServer?.closeAllConnections();
  if (server) await Promise.race([server.close(), delay(1500)]);
  await rm(profile, { recursive: true, force: true, maxRetries: 3 });
}

import { execFile, spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtemp, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { promisify } from 'node:util';
import { build } from '../../app/node_modules/esbuild/lib/main.js';

const root = fileURLToPath(new URL('.', import.meta.url));
const path = name => join(root, name);
const run = promisify(execFile);
const now = () => new Date().toISOString();
const criteria = ['blank', 'context', 'bridge', 'official'];
const goalPath = path('goal.json');
const statePath = path('state.json');
const lastGoodPath = path('demo.html');
const chrome = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const initialGoal = await readFile(goalPath, 'utf8');
const hash = text => createHash('sha256').update(text).digest('hex');
const goalHash = hash(initialGoal);
const goal = JSON.parse(initialGoal);
const consoleLine = (item) => item?.message || '';
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
const canonicalError = error => String(error?.message || error).split('\n').slice(0, 3).join(' ').slice(0, 320);

function fail(cause, detail) {
  return Object.assign(Error(detail), { causeCode: cause });
}

async function atomic(file, content) {
  const draft = file + '.new';
  await writeFile(draft, content);
  await rename(draft, file);
}

async function loadState() {
  try {
    return JSON.parse(await readFile(statePath, 'utf8'));
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
    return { goalHash, openedAt: Date.now(), records: [], passed: [], stopped: null };
  }
}

async function record(state) {
  await atomic(statePath, JSON.stringify(state, null, 2) + '\n');
  const rows = state.records.map(item => `| ${item.round} | ${item.id} | ${item.ok ? '통과' : '실패'} | ${item.detail.replaceAll('|', '/')} |`);
  await atomic(path('RESULTS.md'), [
    '# 無뚝뚝 로컬 검증 기록',
    '',
    goal.goal,
    '',
    '| 회차 | 항목 | 결과 | 근거 |',
    '| ---: | --- | --- | --- |',
    ...rows,
    '',
    `- 종료 상태: ${state.stopped || '진행 중'}`,
    `- 다음 할 일: ${state.next || '없음'}`,
    `- 마지막 정상본: ${state.goodHash ? 'demo.html · ' + state.goodHash.slice(0, 12) : '없음'}`,
    '- 실물 G2: 미검증.',
    '',
  ].join('\n'));
}

async function makeHtml(id) {
  const source = await readFile(path('demo-source.js'), 'utf8');
  const shell = await readFile(path('shell.html'), 'utf8');
  const stage = criteria.indexOf(id);
  const result = await build({
    stdin: { contents: source, resolveDir: root, sourcefile: 'demo-source.js' },
    bundle: true, write: false, minify: true, format: 'esm', platform: 'browser',
    define: {
      __FIXTURES__: JSON.stringify(goal.fixtures),
      __CONTEXT__: String(stage >= 1),
      __BRIDGE__: String(stage >= 2),
    },
  });
  return shell.replace('/* OFFLINE_BUNDLE */', () => result.outputFiles[0].text.replace(/<\/script/gi, '<\\/script'));
}

function expectResult(current, id) {
  const checks = criteria.slice(0, criteria.indexOf(id) + 1);
  if (checks.some(check => current[check] !== true)) throw fail('browser-assertion', JSON.stringify(current));
}

async function browserCheck(browserFile, profile, id, remaining) {
  const verifyUrl = pathToFileURL(browserFile);
  verifyUrl.searchParams.set('verify', '1');
  const { stdout } = await run(chrome, [
    '--headless', '--no-first-run', '--no-default-browser-check', '--disable-background-networking',
    '--disable-sync', '--disable-component-update', '--disable-extensions',
    '--virtual-time-budget=4000', '--user-data-dir=' + profile, '--dump-dom', verifyUrl.href,
  ], { timeout: Math.min(45_000, remaining), maxBuffer: 500_000 });
  const data = stdout.match(/data-result="([^"]+)"/)?.[1];
  if (!data) throw fail('browser-no-evidence', 'Chrome에서 동작 검증 결과를 받지 못했습니다.');
  const current = JSON.parse(decodeURIComponent(data));
  expectResult(current, id);
  return current.outputs?.map(entry => entry.line || '빈 화면').join(' / ') || '초기 상태와 선택 직후 빈 화면 확인';
}

async function simulatorCheck(file, attempts, remaining) {
  const port = 9913;
  const api = 'http://127.0.0.1:' + port;
  for (const fixture of goal.fixtures.slice(0, 2)) {
    const local = pathToFileURL(file);
    local.searchParams.set('g2', '1');
    local.searchParams.set('case', fixture.id);
    const url = attempts ? 'data:text/html;charset=utf-8,%3Ctitle%3EG2%20offline%20probe%3C%2Ftitle%3E' : local.href;
    const child = spawn('evenhub-simulator', [url, '--no-aid', '--automation-port', String(port)], {
      detached: true, stdio: ['ignore', 'pipe', 'pipe'],
    });
    let output = '';
    let exited = false;
    let failedStart;
    child.stdout.on('data', data => { output = (output + data).slice(-5000); });
    child.stderr.on('data', data => { output = (output + data).slice(-5000); });
    child.once('exit', () => { exited = true; });
    child.once('error', error => { failedStart = error; exited = true; });
    const until = async check => {
      const deadline = Date.now() + Math.min(9000, remaining);
      do {
        if (failedStart) throw fail('simulator-missing', canonicalError(failedStart));
        if (exited) {
          const badUrl = /expected http:\/\/ or https:\/\//.test(output);
          throw fail(badUrl ? 'serverless-url' : 'simulator-start',
            output.split('\n').find(row => row.trim()) || '시뮬레이터 실행 실패');
        }
        if (await check().catch(() => false)) return;
        await pause(100);
      } while (Date.now() < deadline);
      throw fail('simulator-no-evidence', '로컬 탭과 화면 변화를 검증하지 못했습니다.');
    };
    const get = async suffix => {
      const response = await fetch(api + suffix, { signal: AbortSignal.timeout(500) });
      if (!response.ok) throw Error('Simulator endpoint error');
      return response;
    };
    const frame = async () => Buffer.from(await (await get('/api/screenshot/glasses')).arrayBuffer());
    try {
      await until(async () => {
        const log = await (await get('/api/console')).json();
        return log.entries.some(row => consoleLine(row).includes('MUD_G2_READY'));
      });
      const blank = await frame();
      const tapped = await fetch(api + '/api/input', {
        method: 'POST', headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({action: 'click'}), signal: AbortSignal.timeout(1000),
      });
      if (!tapped.ok || !(await tapped.json()).ok) throw fail('simulator-tap', '공식 탭 요청이 실패했습니다.');
      await until(async () => {
        const log = await (await get('/api/console')).json();
        return log.entries.some(row => consoleLine(row).includes('MUD_G2_DISPLAY') &&
          consoleLine(row).includes(fixture.line)) && !(await frame()).equals(blank);
      });
    } finally {
      if (child.pid && !exited) {
        try { process.kill(-child.pid, 'SIGTERM'); } catch {}
        await pause(250);
      }
    }
  }
  return '공식 SDK 탭 뒤 두 대사에 서로 다른 한 줄과 렌즈 변화 확인';
}

const state = await loadState();
if (state.goalHash !== goalHash) throw Error('저장된 합격 기준과 현재 기준이 다릅니다. 기존 실행을 변경하지 않습니다.');
if (state.stopped) {
  console.log(state.stopped);
} else {
  const scratch = await mkdtemp(join(tmpdir(), 'mud-offline-'));
  try {
    while (!state.stopped) {
      const stored = await loadState();
      const currentGoal = await readFile(goalPath, 'utf8');
      if (stored.goalHash !== goalHash && stored.records.length) throw Error('저장한 목표 검증값이 변경됐습니다.');
      if (hash(currentGoal) !== goalHash) throw Error('실행 도중 목표가 변경됐습니다.');
      Object.assign(state, stored);
      const remaining = goal.limits.minutes * 60_000 - (Date.now() - state.openedAt);
      const id = criteria.find(item => !state.passed.includes(item));
      if (!id || state.records.length >= goal.limits.rounds || remaining <= 0) {
        state.stopped = !id ? '모든 항목 통과' : remaining <= 0 ? '30분 제한' : '5회 제한';
        state.next = id || null;
        await record(state);
        break;
      }
      const entry = { round: state.records.length + 1, id, at: now(), ok: false, detail: '' };
      try {
        if (id === 'official') {
          entry.detail = await simulatorCheck(lastGoodPath, state.records.filter(row => row.id === id).length, remaining);
        } else {
          const file = join(scratch, id + '.html');
          const html = await makeHtml(id);
          await writeFile(file, html);
          entry.detail = await browserCheck(file, join(scratch, 'chrome-' + entry.round), id, remaining);
          await atomic(lastGoodPath, html);
          state.goodHash = hash(html);
        }
        entry.ok = true;
        state.passed.push(id);
      } catch (error) {
        entry.cause = error.causeCode || (error.killed ? 'round-timeout' : 'round-error');
        entry.detail = canonicalError(error);
      }
      state.records.push(entry);
      state.next = criteria.find(item => !state.passed.includes(item)) || null;
      const repeats = entry.cause ? state.records.filter(item => item.id === id && item.cause === entry.cause).length : 0;
      if (!state.next) state.stopped = '모든 항목 통과';
      else if (repeats >= goal.limits.sameCause) state.stopped = '같은 원인 두 번: ' + entry.detail;
      else if (Date.now() - state.openedAt >= goal.limits.minutes * 60_000) state.stopped = '30분 제한';
      else if (state.records.length >= goal.limits.rounds) state.stopped = '5회 제한';
      await record(state);
      console.log(`${entry.round}. ${id} ${entry.ok ? '통과' : '실패'} · ${entry.detail}`);
    }
  } finally {
    await rm(scratch, {recursive: true, force: true});
  }
  console.log(state.stopped);
}

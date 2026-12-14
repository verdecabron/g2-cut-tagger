#!/usr/bin/env node
import { spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  appendFileSync, existsSync, mkdirSync, openSync, closeSync,
  readFileSync, readdirSync, renameSync, unlinkSync, writeFileSync,
} from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

const dir = 'ralph/.loop';
const planPath = 'ralph/fix_plan.md';
const changelogPath = 'ralph/changelog.md';
const order = ['1', '2', '3', '4', '4b', '9', '10', '4c', '5', '6', '7', '8'];
const requirements = {
  '2': ['1'], '3': ['2'], '4': ['3'], '4b': ['4'], '9': ['4b'], '10': ['9'],
  '4c': ['4'], '5': ['3'], '7': ['2'],
};
const waitFor = { '4c': ['10'], '5': ['4', '4b', '9', '10', '4c'], '6': ['5'] };
const paths = {
  '1': ['app/tagger.html', 'app/src/tagger{,-state,-client}.js', 'app/src/scenes-parse.js',
    'app/src/tagger-{state,client}.test.js', 'app/src/scenes-parse.test.js'],
  '2': ['app/server/tagger-relay{,.test}.mjs', 'app/src/{timecode,shotlog,markers-xml}{,.test}.js'],
  '3': ['rehearsal/tagger-demo/{run-g2.mjs,README.md}'],
  '4': ['app/server/tagger-relay{,.test}.mjs', 'app/src/{audio-source,scene-match,shotlog}{,.test}.js',
    'app/src/tagger.js', 'rehearsal/tagger-demo/{run-g2.mjs,README.md}'],
  '4b': ['app/src/{term-explain,shotlog}{,.test}.js', 'app/server/tagger-relay{,.test}.mjs', 'app/src/tagger.js'],
  '9': ['app/src/{term-explain,shotlog}{,.test}.js', 'app/server/tagger-relay{,.test}.mjs',
    'app/src/tagger.js', 'app/tools/judge-eval.mjs', 'rehearsal/tagger-demo/run-g2.mjs'],
  '10': ['app/src/tagger{,-state,-client}.js', 'app/src/tagger-state.test.js', 'app/src/shotlog{,.test}.js',
    'app/server/tagger-relay{,.test}.mjs', 'app/questions.txt', 'rehearsal/tagger-demo/{run-g2.mjs,README.md}'],
  '4c': ['app/src/tagger.js', 'app/src/audio-source{,.test}.js', 'app/server/tagger-relay{,.test}.mjs', 'app/app.json'],
  '5': ['rehearsal/tagger-demo/{demo-scenario.json,run-g2.mjs,README.md}', 'ralph/demo-{pick,term,scene,stop}.png'],
  '6': ['ralph/submission.md'],
  '7': ['ralph/sample-markers.{xml,csv}', 'ralph/README.md'],
  '8': ['app/app.json'],
};

function expand(pattern) {
  const match = /\{([^{}]+)\}/.exec(pattern);
  return match ? match[1].split(',').flatMap(value => expand(pattern.replace(match[0], value))) : [pattern];
}

export function nextItem(done, blocked, { submissionOnly, optional }) {
  const queue = submissionOnly ? ['5', '6', '7', '8'] : order;
  const resolved = item => done.has(item) || blocked.has(item);
  return queue.find(item => !resolved(item) &&
    (!['7', '8'].includes(item) || (optional && done.has('5') && done.has('6'))) &&
    (requirements[item] ?? []).every(prerequisite => done.has(prerequisite)) &&
    (waitFor[item] ?? []).every(prerequisite => resolved(prerequisite) ||
      (submissionOnly && item === '5')));
}

function git(...args) {
  const result = spawnSync('git', args, { encoding: 'utf8', timeout: 4000, maxBuffer: 2 * 1024 * 1024 });
  if (result.status !== 0) throw new Error(result.stderr.trim() || `git ${args[0]} 실패`);
  return result.stdout;
}

const head = () => git('rev-parse', 'HEAD').trim();
const nulPaths = output => output.split('\0').filter(Boolean);
const changedPaths = () => [...new Set([
  ...nulPaths(git('diff', '--name-only', '-z', '--no-renames', 'HEAD')),
  ...nulPaths(git('ls-files', '--others', '--exclude-standard', '-z')),
])];
const clean = () => git('status', '--porcelain', '--untracked-files=all').length === 0;
const log = message => {
  const line = `${new Date().toISOString()} ${message}\n`;
  appendFileSync('ralph/loop.log', line);
  process.stdout.write(line);
};

function commit(message, files, deadline) {
  assertBeforeDeadline(deadline);
  if (!files.length) return head();
  git('add', '--', ...files);
  return commitStaged(message, files, deadline);
}

function commitStaged(message, allowed, deadline) {
  const staged = nulPaths(git('diff', '--cached', '--name-only', '-z', '--no-renames'));
  if (!staged.length || staged.some(file => !allowed.includes(file))) {
    throw new Error('커밋 인덱스에 예상하지 않은 파일이 있습니다.');
  }
  assertBeforeDeadline(deadline);
  git('-c', 'core.hooksPath=/dev/null', '-c', 'commit.gpgsign=false', 'commit', '-m', message);
  return head();
}

function checkScope(expectedHead, allowed) {
  if (head() !== expectedHead || git('diff', '--cached', '--name-only').trim()) {
    throw new Error('HEAD 또는 인덱스가 바뀌었습니다. 루프를 중지합니다.');
  }
  const files = changedPaths();
  const outside = files.filter(file => !allowed.includes(file));
  if (outside.length) throw new Error(`허용 경로 밖 변경을 보존하고 중지합니다. ${outside.join(', ')}`);
  return files;
}

function run(command, args, { deadline, cwd, stdin, stdout, stderr = stdout }) {
  const duration = deadline - Date.now() - 1500;
  if (duration <= 0) return Promise.resolve({ code: 124, timeout: true });
  return new Promise(done => {
    const input = stdin ? openSync(stdin, 'r') : 'ignore';
    const output = openSync(stdout, 'wx');
    const errors = stderr === stdout ? output : openSync(stderr, 'wx');
    const child = spawn(command, args, { cwd, detached: true, stdio: [input, output, errors] });
    if (stdin) closeSync(input);
    closeSync(output);
    if (errors !== output) closeSync(errors);
    let timedOut = false;
    let interrupted = false;
    let kill;
    function signalGroup(signal) {
      if (!child.pid) return;
      try { process.kill(-child.pid, signal); } catch (error) { if (error.code !== 'ESRCH') throw error; }
    }
    function terminate() {
      signalGroup('SIGTERM');
      kill ??= setTimeout(() => signalGroup('SIGKILL'), 1000);
    }
    const timer = setTimeout(() => {
      timedOut = true;
      terminate();
    }, duration);
    const stop = () => {
      interrupted = true;
      terminate();
    };
    process.once('SIGINT', stop);
    process.once('SIGTERM', stop);
    child.on('error', error => {
      appendFileSync(stderr, `${error.message}\n`);
    });
    child.on('close', (code, signal) => {
      clearTimeout(timer);
      clearTimeout(kill);
      signalGroup('SIGKILL');
      process.removeListener('SIGINT', stop);
      process.removeListener('SIGTERM', stop);
      done({ code: timedOut ? 124 : interrupted ? 130 : code ?? 1, timedOut, signal });
    });
  });
}

function readPlan() {
  const lines = readFileSync(planPath, 'utf8').split('\n');
  const rows = new Map();
  for (const [index, line] of lines.entries()) {
    const match = /^\| \[([ x])\] \| (\d+[a-z]?)\. /.exec(line);
    if (match === null) continue;
    if (!order.includes(match[2]) || rows.has(match[2])) throw new Error(`fix_plan.md 항목 ID 오류 (${match[2]})`);
    rows.set(match[2], { done: match[1] === 'x', line, index });
  }
  if (rows.size !== order.length) throw new Error('fix_plan.md 항목이 누락되었습니다.');
  return { rows, lines, done: new Set([...rows].filter(([, row]) => row.done).map(([id]) => id)) };
}

function acceptedPlan(item, { lines, rows }, n, verdict, result) {
  const row = rows.get(item);
  lines[row.index] = row.line.replace('| [ ] |', '| [x] |').replace(/\|\s*\|$/,
    `| 루프 ${n}, 독립 검토 ${verdict}, ${result.summary.replaceAll('|', '/').replace(/\s+/g, ' ').slice(0, 350)} |`);
  return lines.join('\n');
}

function parseResult(file) {
  if (!existsSync(file)) return {};
  try {
    const result = JSON.parse(readFileSync(file, 'utf8'));
    if (typeof result.summary !== 'string' || !result.summary.trim() ||
      (result.session !== undefined && !/^[\w-]+$/.test(result.session))) return {};
    return result;
  } catch {
    return {};
  }
}

function save(state) {
  const file = `${dir}/state.json`;
  writeFileSync(`${file}.tmp`, `${JSON.stringify(state, null, 2)}\n`, { flush: true });
  renameSync(`${file}.tmp`, file);
}

const hash = content => createHash('sha256').update(content).digest('hex');

function acceptanceEvidence(round) {
  const job = `${dir}/round-${round}`;
  if (reviewVerdict(`${job}/review.md`, { code: 0 }) !== 'PASS') {
    throw new Error('승인 검토의 PASS 근거가 없습니다.');
  }
  return Object.fromEntries(['npm.log', 'check-good.log', 'evidence.log', 'review.md']
    .map(name => [name, hash(readFileSync(`${job}/${name}`))]));
}

function completeAcceptance(state, commitHead) {
  const pending = state.pendingAcceptance;
  state.head = commitHead;
  state.accepted[pending.item] = { ...pending.record, head: commitHead };
  state.active = null;
  delete state.pendingAcceptance;
  save(state);
}

function accept(state, item, plan, round, outcome, deadline) {
  assertBeforeDeadline(deadline);
  const files = {
    [planPath]: acceptedPlan(item, plan, round, outcome.verdict, outcome.result),
    [changelogPath]: readFileSync(changelogPath, 'utf8') +
      `\n- 루프 ${round} · #${item} · ${outcome.result.summary.trim().replace(/\s+/g, ' ')} · npm test와 check-good PASS · 검토 PASS · ${dir}/round-${round}\n`,
  };
  state.pendingAcceptance = {
    item, round, parent: state.head, message: `Ralph ${round}: #${item} 검증 완료`,
    files: Object.fromEntries(Object.entries(files).map(([file, contents]) => [file, hash(contents)])),
    evidence: acceptanceEvidence(round),
    record: {
      round, summary: outcome.result.summary, session: outcome.result.session, demoMode: outcome.demoMode,
      evidence: `${dir}/round-${round}/evidence.log`, review: `${dir}/round-${round}/review.md`,
    },
  };
  save(state);
  assertBeforeDeadline(deadline);
  for (const [file, contents] of Object.entries(files)) writeFileSync(file, contents);
  const acceptedHead = commit(state.pendingAcceptance.message, Object.keys(files), deadline);
  completeAcceptance(state, acceptedHead);
}

function recoverAcceptance(state) {
  const pending = state.pendingAcceptance;
  if (!pending) return;
  const fail = () => new Error(`루프 ${pending.round} 승인 복구 근거가 일치하지 않습니다. HEAD·작업 트리·검토 로그를 보존했습니다.`);
  const current = head();
  const parents = git('show', '-s', '--format=%P', current).trim();
  const message = git('show', '-s', '--format=%B', current).trim();
  const files = [changelogPath, planPath].sort();
  if (!clean() || state.active?.item !== pending.item || state.active?.last !== pending.round ||
      pending.parent !== state.head || parents !== pending.parent || message !== pending.message ||
      JSON.stringify(nulPaths(git('diff', '--name-only', '--no-renames', '-z', pending.parent, current)).sort()) !== JSON.stringify(files) ||
      !readPlan().done.has(pending.item)) throw fail();
  if (files.some(file => hash(git('show', `${current}:${file}`)) !== pending.files[file])) throw fail();
  let evidence;
  try { evidence = acceptanceEvidence(pending.round); } catch { throw fail(); }
  if (JSON.stringify(evidence) !== JSON.stringify(pending.evidence)) throw fail();
  completeAcceptance(state, current);
  log(`루프 ${pending.round} · #${pending.item} · 완료 커밋에서 검토 상태 복구`);
}

function acquireLock(lock) {
  const claim = () => writeFileSync(lock, `${process.pid}\n`, { flag: 'wx' });
  try {
    claim();
    return;
  } catch (error) {
    if (error.code !== 'EEXIST') throw error;
  }
  // Only one contender may inspect and remove a dead owner's lock.
  const reaping = `${lock}.reaping`;
  writeFileSync(reaping, `${process.pid}\n`, { flag: 'wx' });
  try {
    if (existsSync(lock)) {
      const owner = readFileSync(lock, 'utf8').trim();
      const pid = Number(owner);
      if (!/^[1-9]\d*$/.test(owner) || !Number.isSafeInteger(pid) || pid > 2 ** 31 - 1) {
        throw new Error('루프 잠금 PID를 확인할 수 없습니다.');
      }
      try {
        process.kill(pid, 0);
        throw new Error(`루프 잠금 소유 PID ${pid}가 실행 중입니다.`);
      } catch (error) {
        if (error.code !== 'ESRCH') throw error;
      }
      unlinkSync(lock);
    }
    claim();
  } finally {
    unlinkSync(reaping);
  }
}

const limits = {
  checkpoint: Date.parse('2026-12-15T13:30:00+09:00'),
  deadline: Date.parse('2026-12-15T14:30:00+09:00'),
  start: Date.parse('2026-12-15T00:00:00+09:00'),
};

function reconcileDone(status) {
  if (status === 'DONE' && !existsSync('ralph/DONE')) {
    writeFileSync('ralph/DONE', '5번과 6번 검증 완료\n', { flag: 'wx' });
  } else if (status !== 'DONE' && existsSync('ralph/DONE')) {
    unlinkSync('ralph/DONE');
  }
}

function finish(state, status, message) {
  state.status = status;
  save(state);
  reconcileDone(status);
  log(`${status} · ${message}`);
  publishBoard(state);
}

// 상황판. 바퀴마다 ralph/board.json 에 요약을 적어 커밋하고 origin 으로 푸시한다. Vercel 이 그 푸시로 다시 빌드한다.
// 실패해도 루프는 계속한다. RALPH_NO_PUSH=1 이면 푸시만 건너뛴다. .loop/ 는 git 밖이라 이 파일이 바깥에서 보이는 전부다.
function pushOrigin() {
  if (process.env.RALPH_NO_PUSH) return '푸시 생략';
  const remote = spawnSync('git', ['remote', 'get-url', 'origin'], { encoding: 'utf8', timeout: 4000 });
  if (remote.status !== 0) return 'origin 없음';
  const pushed = spawnSync('git', ['push', '-q', 'origin', 'HEAD'], { encoding: 'utf8', timeout: 60_000 });
  if (pushed.status === 0) return '푸시';
  return `푸시 실패: ${(pushed.stderr || pushed.error?.message || '').trim().split('\n').pop() || '원인 불명'}`;
}

function publishBoard(state) {
  try {
    const rounds = [];
    for (let r = 1; r <= state.round; r++) {
      const job = `${dir}/round-${r}`;
      if (!existsSync(job)) continue;
      const read = name => existsSync(`${job}/${name}`) ? readFileSync(`${job}/${name}`, 'utf8') : '';
      let result = null;
      try { result = JSON.parse(read('result.json')); } catch {}
      const review = read('review.md');
      const first = review.split('\n')[0] || '';
      const item = (/지정 항목 #(\S+),/.exec(read('prompt.md')) || [])[1] || '';
      rounds.push({
        round: r, item,
        verdict: review ? (/FIX/.test(first) ? 'FIX' : /PASS/.test(first) ? 'PASS' : 'SKIP') : null,
        reviewHead: first.slice(0, 200), reviewBody: review.split('\n').slice(1, 8).join(' ').slice(0, 400),
        ready: result?.ready ?? null, summary: String(result?.summary || '').slice(0, 300),
        checkGoodTail: read('check-good.log').trim().split('\n').slice(-3),
        npmTail: read('npm.log').split('\n').filter(line => /^(ℹ|#) (pass|fail)/.test(line)).slice(-2),
        codexTokens: Number((/tokens used\s*\n\s*([\d,]+)/.exec(read('codex.log')) || [])[1]?.replace(/,/g, '') || 0) || null,
      });
    }
    const usage = existsSync(`${dir}/usage.jsonl`) ? readFileSync(`${dir}/usage.jsonl`, 'utf8').split('\n').filter(Boolean)
      .map(line => { try { return JSON.parse(line); } catch { return null; } }).filter(Boolean) : [];
    const usd = {};
    for (const entry of usage) usd[entry.who || '?'] = (usd[entry.who || '?'] || 0) + (entry.usd || 0);
    const logTail = existsSync('ralph/loop.log') ? readFileSync('ralph/loop.log', 'utf8').trim().split('\n').slice(-40) : [];
    const board = {
      builtAt: new Date().toISOString(), round: state.round, status: state.status ?? 'RUNNING',
      active: state.active ? { item: state.active.item, attempt: state.active.attempt, last: state.active.last } : null,
      accepted: state.accepted, blocked: state.blocked, usd, rounds, logTail,
    };
    const file = 'ralph/board.json';
    const next = `${JSON.stringify(board, null, 1)}\n`;
    if (existsSync(file) && readFileSync(file, 'utf8') === next) return;
    writeFileSync(file, next);
    git('add', '--', file);
    git('-c', 'core.hooksPath=/dev/null', '-c', 'commit.gpgsign=false', 'commit', '-q', '-m', `상황판: 루프 ${state.round}`);
    state.head = head();
    save(state);
    log(`상황판 커밋 · ${pushOrigin()}`);
  } catch (error) {
    log(`상황판 갱신 실패 · ${error.message}`);
  }
}

function reconcile(state, done) {
  if (state.head && state.head !== head()) throw new Error('기록한 HEAD가 현재 HEAD와 다릅니다. 최근 변경을 확인해 주세요.');
  if (state.active && done.has(state.active.item)) throw new Error('진행 중 항목이 이미 체크돼 있습니다.');
}

function assertBeforeDeadline(deadline) {
  if (Date.now() >= deadline) {
    const error = new Error('14:30 마감입니다.');
    error.code = 'RALPH_DEADLINE';
    throw error;
  }
}

function block(state, reason, deadline) {
  assertBeforeDeadline(deadline);
  const { item, base, findings, last } = state.active;
  const files = nulPaths(git('diff', '--name-only', '-z', '--no-renames', base, 'HEAD'));
  if (files.length) {
    git('restore', '--source', base, '--staged', '--worktree', '--', ...files);
    state.head = commitStaged(`Ralph: ${item} 이전 검증 상태 복원`, files, deadline);
  }
  appendFileSync('ralph/IMPOSSIBLE.md', `\n- ${new Date().toISOString()} · #${item} · 루프 ${last} · ${reason}. ` +
    `${findings ?? ''} 근거는 ${dir}/round-${last}에 있습니다. 재시도는 조건이 달라진 뒤에 합니다.\n`);
  state.head = commit(`Ralph: ${item} 진행 불가 기록`, ['ralph/IMPOSSIBLE.md'], deadline);
  state.blocked[item] = reason;
  state.active = null;
  save(state);
}

function reviewVerdict(file, status) {
  if (status.code !== 0 || !existsSync(file)) return 'BLOCKED';
  const match = /^판정: (PASS|FIX)\s*$/.exec(readFileSync(file, 'utf8').split('\n')[0]);
  return match?.[1] ?? 'BLOCKED';
}

async function workRound(state, plan, round, review, roundDeadline, hardDeadline) {
  const { item, attempt } = state.active;
  const job = `${dir}/round-${round}`;
  mkdirSync(job);
  const allowed = paths[item].flatMap(expand);
  const resultPath = `${job}/result.json`;
  const before = new Set(existsSync('out') ? readdirSync('out') : []);
  const base = head();
  const fallback = item === '5' && !plan.done.has('4');
  const approvedFeatures = ['4', '4b', '9', '10', '4c'].filter(id => plan.done.has(id));
  const approvedFeatureEvidence = `검토를 통과한 기능은 ${approvedFeatures.join(', ') || '없음'}입니다.`;
  const demo = state.accepted['5'];
  const submissionEvidence = item === '6' ? [
    '[6번 제출 근거]',
    approvedFeatureEvidence,
    demo ? `5번 검토 세션: ${demo.session} · 데모 모드: ${demo.demoMode}
5번 검증: ${demo.summary}
5번 검증 로그: ${demo.evidence}
5번 검토 결과: ${demo.review} (PASS)`
      : '5번 검토 근거 없음. 현재 구현 상태만 설명하는 제출 초안입니다.',
  ].join('\n') : '';
  const prompt = [
    `지정 항목 #${item}, 루프 ${round}, 시도 ${attempt}/2.\n${plan.rows.get(item).line}`,
    `수정 허용 경로는 아래 목록뿐입니다.\n${allowed.join('\n')}`,
    `완료한 경우 ${resultPath}에 {"ready":true,"summary":"실제 구현과 검증 근거","session":"이번 out 세션 ID"}를 씁니다.\n세션 없는 항목은 session을 생략합니다. 끝내지 못했으면 ready를 false로 쓰고 이유를 summary에 적습니다.`,
    submissionEvidence || approvedFeatureEvidence,
    `이전 진행 불가 항목은 ${JSON.stringify(state.blocked)}입니다.`,
    state.active.findings ?? '',
    ['3', '10'].includes(item) ? '드라이버가 이번 루프의 새 세션으로 시뮬레이터를 실행합니다. run-g2.mjs의 --verify --role pd|host --session-id <ID>는 역할 첫 화면을 제스처로 선택하고 out/<ID>/result.json과 세션 산출물을 저장합니다. 추적하는 파일은 검증 실행 중 쓰지 않습니다. 시뮬레이터를 별도로 실행할 필요가 없습니다.' : '',
    item === '8' ? `evenhub pack의 실제 .ehpk를 ${job}/app.ehpk에 저장합니다.` : '',
    fallback ? '이번 #5는 승인된 4번 음성 경로가 없어 버튼 중심 대체 데모를 검증합니다.' : '',
    item === '5' && !plan.done.has('4b') ? '4b번이 완료되지 않았으면 용어 감지 알림은 보여 줄 수 있지만 Claude 풀이 증거로 쓰지 않습니다.' : '',
    readFileSync('ralph/PROMPT.md', 'utf8'),
  ].filter(Boolean).join('\n\n');
  const promptFile = `${job}/prompt.md`;
  writeFileSync(promptFile, prompt);
  const deadline = Math.min(Date.now() + 25 * 60_000, roundDeadline);
  const testingBudget = Math.min((deadline - Date.now()) / 2, item === '9' ? 240_000 : 120_000);
  const codexLog = `${job}/codex.log`;
  const implementation = await run('codex', ['exec', '-s', 'workspace-write',
    '-c', 'approval_policy=never', '-c', 'sandbox_workspace_write.network_access=true',
    '-c', 'model_reasoning_effort=medium', '-'], {
    stdin: promptFile, stdout: codexLog, deadline: deadline - testingBudget,
  });
  log(`루프 ${round} · #${item} · Codex exit ${implementation.code}`);
  if (Date.now() >= hardDeadline) return { deadline: true };
  const files = checkScope(base, allowed);
  if (state.active.lastFix && files.length === 0) return { success: false, reason: 'FIX 이후 수정 없음' };
  const candidate = commit(`Ralph ${round}: #${item} 구현 시도 ${attempt}`, files, hardDeadline);
  state.head = candidate;
  save(state);
  if (implementation.code !== 0) return { success: false, reason: `Codex exit ${implementation.code}` };

  const testLog = `${job}/npm.log`;
  const npm = await run('npm', ['test'], {
    cwd: 'app', stdout: testLog, deadline: Math.min(Date.now() + 90_000, deadline),
  });
  if (Date.now() >= hardDeadline) return { deadline: true };
  checkScope(candidate, []);
  if (npm.code !== 0) return { success: false, reason: `npm test exit ${npm.code}` };
  const result = parseResult(resultPath);
  if (result.ready !== true) return { success: false, reason: result.summary?.slice(0, 300) || '완료 근거 없음' };
  if (result.session && before.has(result.session)) return { success: false, reason: '이전 세션을 검증 근거로 사용할 수 없습니다.' };
  const simLogs = [];
  if (['3', '10'].includes(item)) {
    for (const role of item === '3' ? ['pd'] : ['pd', 'host']) {
      const session = `ralph-${round}-${role}`;
      if (existsSync(`out/${session}`)) return { success: false, reason: `시뮬레이터 세션 ${session}이 이미 있습니다.` };
      const simLog = `${job}/simulate-${role}.log`;
      const simulated = await run(process.execPath, [
        'rehearsal/tagger-demo/run-g2.mjs', '--verify', '--role', role, '--session-id', session,
      ], { stdout: simLog, deadline: Math.min(Date.now() + 60_000, deadline) });
      if (Date.now() >= hardDeadline) return { deadline: true };
      checkScope(candidate, []);
      if (simulated.code !== 0) return { success: false, reason: `시뮬레이터 ${role} exit ${simulated.code}` };
      if (!existsSync(`out/${session}/result.json`)) return { success: false, reason: '새 세션의 시뮬레이터 기대값과 실제값 표가 없습니다.' };
      if (role === 'pd' || item === '10') result.session = session;
      simLogs.push(simLog);
    }
  }
  const checkLog = `${job}/check-good.log`;
  const checker = [process.execPath, ['tools/check-good.mjs', '--stage', item]];
  if (result.session) checker[1].push('--session', result.session);
  if (fallback) checker[1].push('--fallback');
  if (item === '9') checker[1].push('--judge');
  if (item === '8') checker[1].push('--package', `${job}/app.ehpk`);
  const checked = await run(...checker, { stdout: checkLog, deadline: Math.min(Date.now() + 125_000, deadline) });
  if (Date.now() >= hardDeadline) return { deadline: true };
  checkScope(candidate, []);
  if (checked.code !== 0) return { success: false, reason: `check-good exit ${checked.code}` };

  const reviewFile = `${job}/review.md`;
  const evidence = `${job}/evidence.log`;
  const simulatorEvidence = result.session && simLogs.length > 0 ? [`out/${result.session}/result.json`] : [];
  const verificationOutputs = [checkLog, ...simLogs, ...simulatorEvidence].map(file =>
    `[${file}]\n${readFileSync(file, 'utf8').split('\n').slice(-30).join('\n')}`);
  writeFileSync(evidence, [result.summary, ...verificationOutputs, submissionEvidence].filter(Boolean).join('\n\n'));
  const status = await run(review, [
    String(round), item, base, candidate, testLog, evidence, state.active.lastFix ?? '', state.active.base,
  ], {
    stdout: reviewFile, stderr: `${job}/review.stderr.log`, deadline: Math.min(Date.now() + 90_000, deadline),
  });
  if (Date.now() >= hardDeadline) return { deadline: true };
  checkScope(candidate, []);
  if (status.code === 130) return { success: false, reason: '검토 exit 130' };
  const verdict = reviewVerdict(reviewFile, status);
  if (verdict !== 'PASS') return { success: false, reason: `검토 ${verdict} (exit ${status.code}, ${reviewFile})`,
    findings: verdict === 'FIX' ? readFileSync(reviewFile, 'utf8').slice(0, 3500) : undefined,
    lastFix: verdict === 'FIX' ? reviewFile : undefined };
  const demoMode = item === '5' ? (fallback ? '버튼 대체' : '전사 포함') : undefined;
  return { success: true, result, verdict, demoMode };
}

export async function runLoop({ max, optional = false, review = 'tools/claude-review.sh', schedule = limits } = {}) {
  if (Date.now() < schedule.start) throw new Error('행사 당일에 시작해 주세요.');
  mkdirSync(dir, { recursive: true });
  const lock = `${dir}/lock`;
  acquireLock(lock);
  try {
    const state = existsSync(`${dir}/state.json`) ? JSON.parse(readFileSync(`${dir}/state.json`, 'utf8')) :
      { round: 0, blocked: {}, accepted: {}, active: null, head: head() };
    state.accepted ??= {};
    try {
      recoverAcceptance(state);
      if (!clean()) throw new Error('시작하려면 작업 트리와 인덱스가 깨끗해야 합니다.');
      reconcile(state, readPlan().done);
    } catch (error) {
      reconcileDone(undefined);
      throw error;
    }
    reconcileDone(state.status);
    const verifiedSubmission = () => ['5', '6'].every(item => Boolean(state.accepted[item]));
    const finishDeadline = () => finish(state, 'DEADLINE',
      '14:30 마감으로 종료합니다. 검증을 마치지 못한 작업과 로그를 보존합니다.');
    try {
      for (let count = 0; count < max; count += 1) {
        if (Date.now() >= schedule.deadline) return finishDeadline();
        if (existsSync('ralph/STOP')) return finish(state, 'STOP', '현재 바퀴 뒤 종료합니다.');
        const submissionOnly = Date.now() >= schedule.checkpoint || existsSync('ralph/SUBMIT'); // ralph/SUBMIT: 사람이 12:50에 5·6 전환을 앞당기는 스위치
        const plan = readPlan();
        if (submissionOnly && state.active && !['5', '6', '7', '8'].includes(state.active.item)) {
          block(state, '13:30 제출 우선 전환', schedule.deadline);
        }
        if (state.active?.attempt >= 2) block(state, '이전 시도가 완료 처리 전에 종료됨', schedule.deadline);
        const propagated = [];
        if (submissionOnly) {
          for (const id of order.slice(0, order.indexOf('5'))) {
            if (!plan.done.has(id) && !(id in state.blocked)) {
              state.blocked[id] = '13:30 이후 제출 우선으로 보류';
              propagated.push(`- #${id} · ${state.blocked[id]}\n`);
            }
          }
        }
        for (const id of order) {
          if (plan.done.has(id) || id in state.blocked) continue;
          const prerequisite = (requirements[id] ?? []).find(required => required in state.blocked);
          if (!prerequisite) continue;
          state.blocked[id] = `선행 #${prerequisite} 미완료`;
          propagated.push(`- #${id} · ${state.blocked[id]}\n`);
        }
        if (propagated.length) {
          assertBeforeDeadline(schedule.deadline);
          appendFileSync('ralph/IMPOSSIBLE.md', `\n${propagated.join('')}`);
          state.head = commit('Ralph: 선행 조건 미충족 기록', ['ralph/IMPOSSIBLE.md'], schedule.deadline);
          save(state);
        }
        const item = state.active?.item ?? nextItem(plan.done, new Set(Object.keys(state.blocked)), { submissionOnly, optional });
        if (!item) {
          if (verifiedSubmission() && plan.done.has('5') && plan.done.has('6')) {
            return finish(state, 'DONE', '데모와 설명문 검증 완료');
          }
          return finish(state, 'BLOCKED', '제출에 필요한 검증이 남았으며 실행 가능한 항목이 없습니다.');
        }
        const roundDeadline = Math.min(schedule.deadline,
          !submissionOnly && !['5', '6', '7', '8'].includes(item) ? schedule.checkpoint : schedule.deadline);
        const round = ++state.round;
        state.active ??= { item, base: head(), attempt: 0 };
        state.active.attempt += 1;
        state.active.last = round;
        state.status = 'RUNNING';
        save(state);
        reconcileDone(state.status);
        const outcome = await workRound(state, plan, round, review, roundDeadline, schedule.deadline);
        if (outcome.deadline || Date.now() >= schedule.deadline) return finishDeadline();
        if (outcome.success) {
          accept(state, item, plan, round, outcome, schedule.deadline);
          log(`루프 ${round} · #${item} · 검증 완료`);
        } else {
          if (outcome.findings) {
            state.active.findings = outcome.findings;
            state.active.lastFix = outcome.lastFix;
          }
          save(state);
          log(`루프 ${round} · #${item} · ${outcome.reason}`);
          if (state.active.attempt >= 2) block(state, outcome.reason, schedule.deadline);
          if (/exit 130(?:$|[,)])/.test(outcome.reason)) return finish(state, 'STOP', '인터럽트 신호로 종료합니다.');
        }
        publishBoard(state);
      }
      if (Date.now() >= schedule.deadline) return finishDeadline();
      if (existsSync('ralph/STOP')) return finish(state, 'STOP', '현재 바퀴 뒤 종료합니다.');
      const completed = readPlan().done;
      if (verifiedSubmission() && completed.has('5') && completed.has('6')) {
        return finish(state, 'DONE', '데모와 설명문 검증 완료');
      }
      finish(state, 'LIMIT', '설정한 바퀴 수에 도달했습니다.');
    } catch (error) {
      if (error.code === 'RALPH_DEADLINE') return finishDeadline();
      throw error;
    }
  } finally {
    unlinkSync(lock);
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  try {
    const { values, positionals } = parseArgs({
      options: { optional: { type: 'boolean' }, review: { type: 'boolean' } },
      allowPositionals: true,
    });
    const max = Number(positionals[0] ?? 40);
    if (positionals.length > 1 || !Number.isSafeInteger(max) || max < 1) throw new Error('양의 최대 바퀴 수가 필요합니다.');
    if (!values.review) throw new Error('교차 검토 허용을 확인한 뒤 --review를 붙여 시작해 주세요.');
    await runLoop({ max, optional: values.optional });
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}

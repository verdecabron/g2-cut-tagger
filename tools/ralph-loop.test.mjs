import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmodSync, copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { nextItem, runLoop } from './ralph-loop.mjs';

const source = fileURLToPath(new URL('..', import.meta.url));
const items = ['1', '2', '3', '4', '4b', '9', '10', '4c', '5', '6', '7', '8'];

function fixture(t, { done = [], mode = 'pass', verdict = 'PASS' } = {}) {
  const root = mkdtempSync(join(tmpdir(), 'ralph-harness-test-'));
  const previous = process.cwd();
  const originalPath = process.env.PATH;
  process.chdir(root);
  t.after(() => {
    process.chdir(previous);
    process.env.PATH = originalPath;
  });
  for (const dir of ['ralph', 'tools', 'app/src', 'app/tools', 'bin', 'rehearsal/tagger-demo']) mkdirSync(dir, { recursive: true });
  for (const file of ['ralph/.gitignore', 'ralph/PROMPT.md', 'tools/check-good.mjs']) {
    copyFileSync(join(source, file), file);
  }
  writeFileSync('.gitignore', 'out/\n');
  writeFileSync('ralph/fix_plan.md', items.map(item =>
    `| [${done.includes(item) ? 'x' : ' '}] | ${item}. 검증 | 파일 | 증거 | |\n`).join(''));
  writeFileSync('ralph/IMPOSSIBLE.md', '# 시험\n');
  writeFileSync('ralph/changelog.md', '# 시험\n');
  const fake = (file, content) => {
    writeFileSync(file, content);
    chmodSync(file, 0o755);
  };
  fake('bin/codex', `#!${process.execPath}
const fs = require('node:fs');
const input = fs.readFileSync(0, 'utf8');
const item = input.match(/^지정 항목 #(\\d+[a-z]?)/)[1];
const output = input.match(/ralph\\/\\.loop\\/round-\\d+\\/result\\.json/)[0];
if (item === '1') {
  for (const file of ['app/tagger.html', 'app/src/tagger.js', 'app/src/tagger-state.test.js']) fs.appendFileSync(file, 'fixture\\n');
}
if (item === '6') fs.writeFileSync('ralph/submission.md', '## ① 문제\\n## ② 변경\\n## ③ 검증\\n## ④ 연결\\nmarkers.xml\\n호스트 모드: 미검증\\n');
if ('${mode}' === 'unauthorized') fs.writeFileSync('foreign.txt', 'unrelated');
if ('${mode}' === 'stop') fs.writeFileSync('ralph/STOP', '');
let session = '${mode}' === 'stale' ? 'previous' : undefined;
if (item === '5') {
  session = 'demo-current';
  fs.mkdirSync('out/' + session, { recursive: true });
  const dir = 'out/' + session;
  fs.writeFileSync(dir+'/events.jsonl', '{}\\n');
  fs.writeFileSync(dir+'/tags.json', JSON.stringify({session_id: session, events:[{tag:'PICK'},{tag:'POINT'}]}));
  fs.writeFileSync(dir+'/markers.xml', '<sequence><rate><timebase>60</timebase><ntsc>TRUE</ntsc></rate><marker></marker></sequence>');
  fs.writeFileSync(dir+'/markers.csv', 'marker\\nPICK\\nPOINT\\n');
  fs.writeFileSync(dir+'/shotlog.md', '# 테이크\\n# 훅\\n# 용어\\n');
  for (const capture of ['pick','stop']) fs.writeFileSync('ralph/demo-'+capture+'.png', Buffer.from('89504e470d0a1a0a', 'hex'));
}
fs.writeFileSync(output, JSON.stringify({ ready: '${mode}' !== 'fail', summary: 'fixture', session }));
`);
  fake('bin/npm', '#!/bin/sh\necho test >> ../ralph/.loop/npm-count\n');
  fake('bin/review', `#!/bin/sh\necho call >> ralph/.loop/review-count\nprintf '판정: ${verdict}\\n'\n`);
  fake('rehearsal/tagger-demo/run-g2.mjs', `#!${process.execPath}
import { mkdirSync, writeFileSync } from 'node:fs';
const role = process.argv[process.argv.indexOf('--role') + 1];
const session = process.argv[process.argv.indexOf('--session-id') + 1];
const dir = 'out/' + session;
mkdirSync(dir, { recursive: true });
const tags = ['TAKE', 'TAKE', 'PICK', 'POINT'];
const frames = [0, 1198, 1258, 1318];
const events = tags.map((tag, index) => ({ tag, sentMs: [50,20050,21050,22050][index], clockId: 'one', source: 'pd', status: 'recorded' }));
writeFileSync(dir+'/events.jsonl', events.map(event => JSON.stringify(event)).join('\\n')+'\\n');
writeFileSync(dir+'/tags.json', JSON.stringify({session_id: session, events}));
writeFileSync(dir+'/result.json', JSON.stringify({session_id: session, passed: true}));
writeFileSync(dir+'/markers.xml', '<sequence><rate><timebase>60</timebase><ntsc>TRUE</ntsc></rate>'+tags.map((tag, index) => '<marker><name>'+tag+'</name><in>'+frames[index]+'</in></marker>').join('')+'</sequence>');
writeFileSync(dir+'/markers.csv', 'marker\\nPICK\\n');
writeFileSync(dir+'/shotlog.md', '# 테이크\\n# 훅\\n# 용어\\n');
console.log('simulated '+role);
`);
  const git = (...args) => {
    const run = spawnSync('git', args, { encoding: 'utf8' });
    assert.equal(run.status, 0, run.stderr);
    return run.stdout;
  };
  git('init', '-q');
  git('config', 'user.name', 'Ralph harness fixture');
  git('config', 'user.email', 'ralph-fixture@localhost');
  if (mode === 'interrupt-acceptance') {
    const nativeGit = spawnSync('/usr/bin/which', ['git'], { encoding: 'utf8' }).stdout.trim();
    fake('bin/git', `#!${process.execPath}
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const args = process.argv.slice(2);
const status = spawnSync(${JSON.stringify(nativeGit)}, args, { stdio: 'inherit' }).status;
if (status === 0 && args.some(arg => /^Ralph \\d+: #\\d[a-z]? 검증 완료$/.test(arg)) &&
    !fs.existsSync('ralph/.loop/commit-ended')) {
  fs.writeFileSync('ralph/.loop/commit-ended', '');
  process.exitCode = 2;
} else process.exitCode = status;
`);
  }
  git('add', '.');
  git('commit', '-qm', 'fixture');
  process.env.PATH = `${join(root, 'bin')}:${originalPath}`;
  const run = (max = 1, { after = false, deadline = Date.now() + 240_000 } = {}) =>
    runLoop({ max, review: 'bin/review', schedule: {
      start: 0, checkpoint: Date.now() + (after ? -5000 : 120_000), deadline,
    } });
  const state = () => JSON.parse(readFileSync('ralph/.loop/state.json', 'utf8'));
  return { git, run, state };
}

test('precedence, optional work and the 13:30 submission switch', () => {
  const select = (done, blocked = [], submissionOnly = false, optional = false) => nextItem(
    new Set(done), new Set(blocked), { submissionOnly, optional });
  assert.equal(select(['1', '2', '3', '4', '4b', '9']), '10');
  assert.equal(select(['1', '2', '3', '4'], ['4b', '9', '10']), '4c');
  assert.equal(select(['1', '2', '3'], [], true), '5');
  assert.equal(select([], ['1', '2', '3', '5'], true), '6');
  assert.equal(select(items.slice(0, 10), [], true), undefined);
  assert.equal(select(items.slice(0, 10), [], true, true), '7');
});

test('two FIX results roll back only the item, including newly added files', async t => {
  const { git, run, state } = fixture(t, { verdict: 'FIX' });
  await run();
  assert.equal(state().round, 1);
  assert.equal(state().status, 'LIMIT');
  assert.equal(state().active.item, '1');
  assert.ok(existsSync('app/tagger.html'));
  await run();
  assert.equal(state().round, 2);
  assert.match(state().blocked['1'], /FIX/);
  assert.equal(existsSync('app/tagger.html'), false);
  assert.equal(git('status', '--porcelain'), '');
  assert.equal(readFileSync('ralph/.loop/npm-count', 'utf8'), 'test\ntest\n');
  assert.equal(readFileSync('ralph/.loop/review-count', 'utf8'), 'call\ncall\n');
  assert.match(readFileSync('ralph/.loop/round-2/prompt.md', 'utf8'), /판정: FIX/);
  assert.equal(existsSync('ralph/DONE'), false);
});

test('scope violations stop and preserve the unapproved change without staging', async t => {
  const { git, run } = fixture(t, { mode: 'unauthorized' });
  await assert.rejects(run(), /허용 경로 밖/);
  assert.equal(git('diff', '--cached', '--name-only'), '');
  assert.ok(existsSync('foreign.txt'));
  assert.equal(existsSync('ralph/.loop/review-count'), false);
});

test('STOP finishes the round while deadline launches nothing', async t => {
  const { run, state } = fixture(t, { mode: 'stop' });
  await run(2);
  assert.equal(state().round, 1);
  assert.equal(state().status, 'STOP');
  assert.match(readFileSync('ralph/fix_plan.md', 'utf8'), /\[x\] \| 1\./);
  assert.equal(existsSync('ralph/DONE'), false);
});

test('already past the hard deadline saves DEADLINE without launching a round', async t => {
  const { run, state } = fixture(t);
  await run(2, { deadline: Date.now() - 1 });
  assert.equal(state().round, 0);
  assert.equal(state().status, 'DEADLINE');
  assert.equal(existsSync('ralph/.loop/npm-count'), false);
});

test('recovers a committed acceptance and a provably dead owner without retesting', async t => {
  const { git, run, state } = fixture(t, { mode: 'interrupt-acceptance' });
  await assert.rejects(run(), /git -c 실패/);
  assert.equal(state().pendingAcceptance.item, '1');
  assert.match(git('show', '-s', '--format=%B'), /Ralph 1: #1 검증 완료/);
  assert.equal(git('status', '--porcelain'), '');
  const dead = spawnSync(process.execPath, ['-e', '']).pid;
  writeFileSync('ralph/.loop/lock', `${dead}\n`);
  writeFileSync('ralph/STOP', '');
  await run();
  assert.equal(state().accepted['1'].round, 1);
  assert.equal(state().pendingAcceptance, undefined);
  assert.equal(state().round, 1);
  assert.equal(readFileSync('ralph/.loop/npm-count', 'utf8'), 'test\n');
  assert.equal(readFileSync('ralph/.loop/review-count', 'utf8'), 'call\n');
  assert.equal(existsSync('ralph/.loop/lock'), false);
});

test('refuses recovery when the committed acceptance has altered review evidence', async t => {
  const { run, state } = fixture(t, { mode: 'interrupt-acceptance' });
  await assert.rejects(run(), /git -c 실패/);
  writeFileSync('ralph/.loop/round-1/review.md', '판정: PASS\n변경된 내용\n');
  writeFileSync('ralph/DONE', 'stale');
  await assert.rejects(run(), /승인 복구 근거가 일치하지 않습니다/);
  assert.equal(existsSync('ralph/DONE'), false);
  assert.ok(state().pendingAcceptance);
  assert.equal(state().accepted['1'], undefined);
});

test('refuses a live lock without removing it and normalizes stale DONE on STOP', async t => {
  const { run, state } = fixture(t);
  mkdirSync('ralph/.loop');
  writeFileSync('ralph/.loop/lock', `${process.pid}\n`);
  await assert.rejects(run(), /실행 중입니다/);
  assert.equal(readFileSync('ralph/.loop/lock', 'utf8'), `${process.pid}\n`);
  const dead = spawnSync(process.execPath, ['-e', '']).pid;
  writeFileSync('ralph/.loop/lock', `${dead}\n`);
  writeFileSync('ralph/DONE', 'stale');
  writeFileSync('ralph/STOP', '');
  await run();
  assert.equal(state().status, 'STOP');
  assert.equal(existsSync('ralph/DONE'), false);
});

test('stage 3 runs its injected simulator command with a new named PD session', async t => {
  const { run, state } = fixture(t, { done: ['1', '2'] });
  await run();
  assert.equal(state().active, null);
  assert.ok(existsSync('out/ralph-1-pd/markers.xml'));
  assert.match(readFileSync('ralph/.loop/round-1/check-good.log', 'utf8'), /PASS PD 발신 프레임/);
});

test('older named sessions fail before good or review can reuse them', async t => {
  const { run, state } = fixture(t, { done: ['1'], mode: 'stale' });
  mkdirSync('out/previous', { recursive: true });
  await run();
  assert.equal(state().active.item, '2');
  assert.equal(existsSync('ralph/.loop/round-1/check-good.log'), false);
  assert.equal(existsSync('ralph/.loop/review-count'), false);
});

test('completed required submission writes DONE and leaves optional work unchecked', async t => {
  const { run, state } = fixture(t, { done: ['1', '2', '3'] });
  await run(2, { after: true });
  assert.equal(state().accepted['5'].session, 'demo-current');
  assert.match(readFileSync('ralph/.loop/round-2/prompt.md', 'utf8'), /demo-current/);
  const evidence = readFileSync('ralph/.loop/round-2/evidence.log', 'utf8');
  assert.match(evidence, /5번 검토 세션: demo-current · 데모 모드: 버튼 대체/);
  assert.match(evidence, /검토를 통과한 기능은 없음/);
  assert.match(evidence, /round-1\/review.md \(PASS\)/);
  assert.equal(state().status, 'DONE');
  assert.ok(existsSync('ralph/DONE'));
  assert.match(readFileSync('ralph/fix_plan.md', 'utf8'), /\[ \] \| 7\./);
});

test('checkboxes without recorded demo and submission proof do not write DONE', async t => {
  const { run, state } = fixture(t, { done: ['1', '2', '3', '5', '6'] });
  await run(1, { after: true });
  assert.equal(state().status, 'BLOCKED');
  assert.equal(existsSync('ralph/DONE'), false);
});

test('cutoff with no verified core still permits a status-only submission draft', async t => {
  const { run, state } = fixture(t);
  await run(2, { after: true });
  assert.equal(state().round, 1);
  assert.equal(state().status, 'BLOCKED');
  assert.ok(state().blocked['5']);
  assert.match(readFileSync('ralph/.loop/round-1/evidence.log', 'utf8'), /5번 검토 근거 없음.*제출 초안/);
  assert.match(readFileSync('ralph/fix_plan.md', 'utf8'), /\[x\] \| 6\./);
  assert.equal(existsSync('ralph/DONE'), false);
});

test('judge flags require exact successful 7–9 out of 9 output', t => {
  fixture(t);
  const script = 'app/tools/judge-eval.mjs';
  const check = (...args) => spawnSync(process.execPath, ['tools/check-good.mjs', ...args], { encoding: 'utf8' });
  writeFileSync(script, "console.log('일치 7/9'); process.exitCode = 1;\n");
  assert.match(check('--stage', 'final', '--judge').stdout, /FAIL 풀었나 판정/);
  writeFileSync(script, "console.log('일치 7/8');\n");
  assert.match(check('--stage', 'final', '--judge').stdout, /FAIL 풀었나 판정/);
  writeFileSync(script, "console.log('일치 7/9');\n");
  assert.match(check('--stage', 'final', '--judge').stdout, /PASS 풀었나 판정/);
  assert.doesNotMatch(check('--stage', 'final').stdout, /풀었나 판정/);
  assert.equal(check('--stage', '3', '--judge').status, 1);
});

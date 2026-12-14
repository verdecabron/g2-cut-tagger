#!/usr/bin/env node
// ralph/GOOD.md 의 자동 점검. Codex 가 루프 안에서 `node tools/check-good.mjs` 로 돌리고, tools/claude-review.sh 도 돌린다.
// 입력 파일이 아직 없는 항목은 "해당 없음"으로 건너뛰고, 있는 항목만 PASS/FAIL 을 낸다. FAIL 이 하나라도 있으면 종료 코드 1.
// 외부 호출은 judge-eval 하나뿐이고 그것도 파일이 있을 때만이다. 키는 어디에도 찍지 않는다.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';

const rows = [];
const row = (what, status, note = '') => rows.push({ what, status, note });

function latestOut() {
  if (!existsSync('out')) return null;
  const dirs = readdirSync('out').map(d => join('out', d)).filter(d => statSync(d).isDirectory());
  if (!dirs.length) return null;
  return dirs.sort((a, b) => statSync(b).mtimeMs - statSync(a).mtimeMs)[0];
}

// 1. npm test (기계적인 것)
{
  const r = spawnSync('npm', ['test'], { cwd: 'app', encoding: 'utf8', timeout: 180_000 });
  const outp = (r.stdout || '') + (r.stderr || '');
  const pass = (outp.match(/^ℹ pass (\d+)/m) || outp.match(/^# pass (\d+)/m) || [])[1];
  const fail = (outp.match(/^ℹ fail (\d+)/m) || outp.match(/^# fail (\d+)/m) || [])[1];
  const failed = outp.split('\n').filter(l => /^not ok|✖/.test(l)).slice(0, 5).join(' / ');
  row('npm test', r.status === 0 ? 'PASS' : 'FAIL', `통과 ${pass ?? '?'} 실패 ${fail ?? '?'}${failed ? ' · ' + failed : ''}`);
}

const out = latestOut();

// 2. 용어 풀이 형식 (GOOD.md 2절: 20자 이하, 문장 하나, 표시명 되풀이 금지)
{
  const f = out && join(out, 'terms.json');
  if (!f || !existsSync(f)) row('용어 풀이 형식', '해당 없음', 'out/<session>/terms.json 없음(4b 전)');
  else {
    const terms = JSON.parse(readFileSync(f, 'utf8'));
    const list = Array.isArray(terms) ? terms : Object.entries(terms).map(([k, v]) => ({ term: k, ...(typeof v === 'string' ? { text: v } : v) }));
    const bad = [];
    for (const t of list) {
      const name = t.term || t.display || t.name || '';
      const text = (t.text || t.explain || t.explanation || '').trim();
      const reasons = [];
      if ([...text].length > 20) reasons.push(`${[...text].length}자`);
      if ((text.match(/[.。]/g) || []).length > 1) reasons.push('문장 둘');
      if (name && text.includes(name)) reasons.push('용어 되풀이');
      if (!text) reasons.push('비어 있음');
      if (reasons.length) bad.push(`${name}: ${reasons.join(',')}`);
    }
    row('용어 풀이 형식', bad.length ? 'FAIL' : 'PASS', bad.length ? bad.slice(0, 5).join(' / ') : `${list.length}개 모두 20자 이하·문장 하나`);
  }
}

// 3. 풀었나 판정 정답표 (실제 API, 파일이 있을 때만)
{
  const f = 'app/tools/judge-eval.mjs';
  if (!existsSync(f)) row('풀었나 판정 7/9', '해당 없음', 'app/tools/judge-eval.mjs 없음(9번 전)');
  else {
    const r = spawnSync('node', ['tools/judge-eval.mjs'], { cwd: 'app', encoding: 'utf8', timeout: 240_000 });
    const m = ((r.stdout || '') + (r.stderr || '')).match(/일치\s*(\d+)\s*\/\s*(\d+)/);
    if (!m) row('풀었나 판정 7/9', 'FAIL', `"일치 n/9" 줄이 없음(exit ${r.status})`);
    else row('풀었나 판정 7/9', Number(m[1]) >= 7 ? 'PASS' : 'FAIL', `일치 ${m[1]}/${m[2]}`);
  }
}

// 4. shotlog.md 절 셋과 훅 문장
{
  const f = out && join(out, 'shotlog.md');
  if (!f || !existsSync(f)) row('shotlog 절 셋', '해당 없음', 'shotlog.md 없음(2번 전)');
  else {
    const s = readFileSync(f, 'utf8');
    const heads = s.split('\n').filter(l => /^#/.test(l)).join(' ');
    const need = ['테이크', '훅', '용어'].filter(k => !heads.includes(k));
    row('shotlog 절 셋', need.length ? 'FAIL' : 'PASS', need.length ? `제목에 없음: ${need.join(', ')}` : '테이크·훅·용어 절 있음');
    const hookSec = s.split(/^#+ .*훅.*$/m)[1] || '';
    const hasQuote = /[가-힣]{6,}/.test(hookSec.replace(/^#.*$/m, ''));
    row('훅 절에 전사 문장', hasQuote ? 'PASS' : 'FAIL', hasQuote ? '문장 있음' : '훅 절에 전사 문장이 없음(POINT 없었으면 데모 시나리오를 본다)');
  }
}

// 5. markers.xml 구조
{
  const f = out && join(out, 'markers.xml');
  if (!f || !existsSync(f)) row('markers.xml 구조', '해당 없음', 'markers.xml 없음(2번 전)');
  else {
    const x = readFileSync(f, 'utf8');
    const ok = /<timebase>\s*60\s*<\/timebase>/.test(x) && /<ntsc>\s*TRUE\s*<\/ntsc>/i.test(x) && /<marker>/.test(x);
    row('markers.xml 구조', ok ? 'PASS' : 'FAIL', ok ? 'timebase 60·ntsc TRUE·marker 있음' : 'timebase 60, ntsc TRUE, marker 중 빠짐');
  }
}

// 6. 데모 캡처 (5번 뒤)
{
  const pngs = ['ralph/demo-pick.png', 'ralph/demo-term.png', 'ralph/demo-scene.png', 'ralph/demo-stop.png'];
  const have = pngs.filter(p => existsSync(p));
  if (!have.length) row('데모 캡처 넷', '해당 없음', '5번 전');
  else row('데모 캡처 넷', have.length === 4 ? 'PASS' : 'FAIL', `${have.length}/4`);
}

const w = Math.max(...rows.map(r => [...r.what].length));
for (const r of rows) console.log(`${r.status.padEnd(6)} ${r.what.padEnd(w + 2)} ${r.note}`);
const fails = rows.filter(r => r.status === 'FAIL').length;
console.log(`check-good: PASS ${rows.filter(r => r.status === 'PASS').length} · FAIL ${fails} · 해당 없음 ${rows.filter(r => r.status === '해당 없음').length}`);
process.exit(fails ? 1 : 0);

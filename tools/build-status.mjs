#!/usr/bin/env node
// 랄프 루프 진행 상황판. ralph/ 의 파일들을 읽어 status/index.html 한 장을 만든다. Vercel 이 푸시마다 이걸 빌드한다.
import { readFileSync, existsSync, readdirSync, mkdirSync, writeFileSync } from 'node:fs';
import { execSync } from 'node:child_process';

const rd = p => existsSync(p) ? readFileSync(p, 'utf8') : '';
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const md = s => esc(s).replace(/`([^`]+)`/g, '<code>$1</code>');
const now = new Date();
const kst = new Date(now.getTime() + 9 * 3600e3).toISOString().replace('T', ' ').slice(0, 16) + ' KST';
let commit = process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7) || '';
let commitMsg = process.env.VERCEL_GIT_COMMIT_MESSAGE || '';
try { if (!commit) { commit = execSync('git rev-parse --short HEAD').toString().trim(); commitMsg = execSync('git log -1 --format=%s').toString().trim(); } } catch {}

// fix_plan: 사람 단계(체크리스트)와 에이전트 단계(표)
const plan = rd('ralph/fix_plan.md');
const sections = []; let cur = null;
for (const line of plan.split('\n')) {
  const h = line.match(/^## (.+)/);
  if (h) { cur = { title: h[1].trim(), human: [], agent: [] }; sections.push(cur); continue; }
  if (!cur) continue;
  const hm = line.match(/^- \[([ x])\] (.*)/);
  if (hm) { cur.human.push({ done: hm[1] === 'x', text: hm[2] }); continue; }
  const am = line.match(/^\| \[([ x])\] \| ([0-9]+[a-z]?)\. (.*)\|\s*$/);
  if (am) { // 본문 안에도 세로줄이 있을 수 있어 뒤에서부터 센다: ... | 파일 | 증거 | (빈칸) |
    const cells = am[3].split(' | ').map(c => c.trim()); while (cells.length && cells.at(-1) === '') cells.pop();
    const evidence = cells.length >= 3 ? cells.at(-1) : ''; const files = cells.length >= 3 ? cells.at(-2) : '';
    cur.agent.push({ done: am[1] === 'x', no: am[2], text: cells.slice(0, Math.max(1, cells.length - 2)).join(' | '), files, evidence });
  }
}
const agent = sections.flatMap(s => s.agent);
const humanSecs = sections.filter(s => s.human.length);
const agentDone = agent.filter(a => a.done).length;
const current = agent.find(a => !a.done);

// loop.log, changelog, reviews, decisions, impossible, usage
const log = rd('ralph/loop.log');
const loopNums = [...log.matchAll(/루프 (\d+)(?:$| · )/gm)].map(m => +m[1]);
let lastLoop = loopNums.length ? Math.max(...loopNums) : 0;
let logTail = log.split('\n').filter(Boolean).slice(-8);
let loopDone = /계획 완료|STOP 파일|루프 종료/.test(log.split('\n').slice(-3).join('\n'));
const changelog = rd('ralph/changelog.md').split('\n').filter(l => /^-? ?루프 \d+/.test(l.trim()) || /^\| ?\d+/.test(l)).map(l => l.replace(/^- /, ''));
let reviews = existsSync('ralph/reviews') ? readdirSync('ralph/reviews').filter(f => /^loop-\d+\.md$/.test(f)).map(f => {
  const n = +f.match(/\d+/)[0]; const t = rd('ralph/reviews/' + f); const first = t.split('\n')[0] || '';
  return { n, verdict: /FIX/.test(first) ? 'FIX' : /PASS/.test(first) ? 'PASS' : 'SKIP', first, body: t.split('\n').slice(1, 6).join(' ') };
}).sort((a, b) => a.n - b.n) : [];
let fixCount = reviews.filter(r => r.verdict === 'FIX').length;
const decisions = rd('ralph/decisions.md').split('\n').filter(l => /^- /.test(l) || /^\d{2}:\d{2}/.test(l)).slice(-12);
const impossibleAgent = (rd('ralph/IMPOSSIBLE.md').split('## 사람이 적는 곳')[0].split('## 에이전트가 적는 곳')[1] || '').split('\n').filter(l => /^- /.test(l));
const usage = rd('ralph/usage.jsonl').split('\n').filter(Boolean).map(l => { try { return JSON.parse(l); } catch { return null; } }).filter(Boolean);
const usd = who => usage.filter(u => (u.who || '').startsWith(who)).reduce((s, u) => s + (u.usd || 0), 0);
let reviewUsd = usd('review'), termUsd = usd('term') + usd('judge') + usd('explain');
// 새 드라이버(tools/ralph-loop.mjs)는 로그·검토·비용을 ralph/.loop/(git 밖)에 두고, 바퀴마다 ralph/board.json 요약을 커밋한다. 있으면 그것이 우선이다.
let board = null; try { board = JSON.parse(rd('ralph/board.json')); } catch {}
if (board) {
  lastLoop = board.round || 0;
  loopDone = ['DONE', 'STOP', 'DEADLINE', 'BLOCKED', 'LIMIT'].includes(board.status);
  logTail = (board.logTail || []).slice(-8);
  reviews = (board.rounds || []).filter(r => r.verdict).map(r => ({ n: r.round, verdict: r.verdict, first: r.reviewHead, body: `#${r.item} ${r.summary || ''} ${r.reviewBody || ''}` }));
  fixCount = reviews.filter(r => r.verdict === 'FIX').length;
  reviewUsd = board.usd?.review || 0; termUsd = Object.entries(board.usd || {}).filter(([k]) => k !== 'review').reduce((s, [, v]) => s + v, 0);
}
const boardActive = board?.active ? `${board.active.item}번 · 시도 ${board.active.attempt}` : '';
const builtAtIso = board?.builtAt || now.toISOString();
const rounds = board?.rounds || [];
const lastRound = rounds.at(-1);
const tokensThis = lastRound?.codexTokens || 0, tokensAll = rounds.reduce((s, r) => s + (r.codexTokens || 0), 0);
const totalUsd = reviewUsd + termUsd, perLoopUsd = lastLoop ? totalUsd / lastLoop : 0;
const fixTwice = rounds.length >= 2 && rounds.at(-1).verdict === 'FIX' && rounds.at(-2).verdict === 'FIX' && rounds.at(-1).item === rounds.at(-2).item;
const loopRunning = !!lastLoop && !loopDone;
const warnings = [];
if (impossibleAgent.length) warnings.push(`IMPOSSIBLE ${impossibleAgent.length}건: ${impossibleAgent[0].replace(/^- /, '').slice(0, 90)}`);
if (fixTwice) warnings.push(`${lastRound.item}번 FIX 2연속 (루프 ${rounds.at(-2).round}·${lastRound.round}). 다음 바퀴에 IMPOSSIBLE로 넘어간다`);
const short = (t, n) => t.length > n ? t.slice(0, n - 1) + '…' : t;

// 역할별 "지금"
const codexNow = loopDone ? `루프 끝 (${board?.status || ''})` : lastLoop ? `루프 ${lastLoop} · ${boardActive || (current ? `${current.no}번 ${current.text.slice(0, 40)}` : '남은 항목 없음')}` : '아직 시작 전 (11:30 예정)';
const lastReview = reviews.at(-1);
const claudeNow = lastReview ? `루프 ${lastReview.n} 검토 → ${lastReview.verdict}` : '첫 바퀴 끝나면 검토 시작';
const humanNext = humanSecs.flatMap(s => s.human.map(h => ({ ...h, sec: s.title }))).find(h => !h.done);
const humanNow = humanNext ? `${humanNext.sec} · ${humanNext.text.slice(0, 60)}` : '남은 사람 단계 없음';

// 파이프라인 상태와 G2 화면 구현 상태
const pushes = (log.match(/커밋·푸시$/gm) || []).length;
const has = p => existsSync(p);
const tagger = rd('app/src/tagger.js');
const itemDone = no => !!agent.find(a => a.no === no && a.done);
const g2 = [
  { name: '역할 선택 (첫 화면)', item: '1', done: itemDone('1') || /role/.test(tagger) && /host/.test(tagger),
    lines: ['▶ PD', '  호스트', '', '스크롤로 고르고 한 번 누르기'] },
  { name: 'PD 모드 · 가편집 속도', item: '1·4', done: itemDone('1'),
    lines: ['REC  00:02:15', 'S2 에탄올에서 아세트알데하이드로  T2', '용어 아세트알데하이드', '[ PICK ]  S2 T2', 'saved 00:02:31:08'] },
  { name: '호스트 모드 · 좋은 콘텐츠', item: '4b·9·10', done: itemDone('10'),
    lines: ['Q. 술 마시면 왜 얼굴이 빨개지나요?', '용어: 아세트알데하이드 · 숙취를 만드는 독', '아직 · 빠진 말: 몸에 쌓이면', '', '아래로 쓸기=다시, 위로 쓸기=훅'] },
];
const files1 = ['app/tagger.html', 'app/src/tagger.js', 'app/src/tagger-state.js', 'app/server/tagger-relay.mjs', 'rehearsal/tagger-demo/run-g2.mjs', 'app/src/audio-source.js', 'app/src/term-explain.js', 'app/questions.txt', 'app/tools/judge-eval.mjs'];
const fileRows = files1.map(f => `<li class="${has(f) ? 'yes' : ''}">${has(f) ? '있음' : '없음'} <code>${f}</code></li>`).join('');
const stage = loopDone ? 'done' : !lastLoop ? 'idle' : (lastReview && lastReview.n === lastLoop) ? (lastReview.verdict === 'FIX' ? 'fix' : 'pass') : 'codex';
const act = k => ({ idle: ['human'], codex: ['codex', 'test'], pass: ['review', 'push'], fix: ['review', 'codex'], done: ['human'] }[stage].includes(k) ? ' active' : '');
const pct = agent.length ? Math.round(agentDone / agent.length * 100) : 0;
const humanAll = humanSecs.flatMap(s => s.human); const humanDone = humanAll.filter(h => h.done).length;

const itemRows = agent.map(a => {
  const st = a.done ? 'done' : (a === current && lastLoop && !loopDone) ? 'now' : 'todo';
  const label = { done: '끝', now: '지금', todo: '대기' }[st];
  return `<tr class="${st}"><td class="st">${label}</td><td class="no">${a.no}</td><td>${md(a.text.length > 160 ? a.text.slice(0, 160) + '…' : a.text)}</td><td class="ev">${md(a.evidence.length > 140 ? a.evidence.slice(0, 140) + '…' : a.evidence)}</td></tr>`;
}).join('');
const humanBlocks = humanSecs.map(s => `<h3>${esc(s.title)} <small>${s.human.filter(h => h.done).length}/${s.human.length}</small></h3><ul>${s.human.map(h => `<li class="${h.done ? 'done' : ''}">${md(h.text.length > 120 ? h.text.slice(0, 120) + '…' : h.text)}</li>`).join('')}</ul>`).join('');
const timeline = [...changelog.map(l => ({ k: 'codex', t: l })), ...reviews.map(r => ({ k: 'claude', t: `루프 ${r.n} 검토: ${r.verdict}. ${r.body.slice(0, 160)}` }))]
  .sort((a, b) => (+(a.t.match(/루프 (\d+)/) || [0, 0])[1]) - (+(b.t.match(/루프 (\d+)/) || [0, 0])[1]));

const reviewMd = (() => {
  const line = (t, n = 160) => String(t).replace(/\s+/g, ' ').trim().slice(0, n);
  const out = [];
  out.push('# 컷 태거 랄프 루프 상태 (검수용)', '', `- 현재 시각: {{NOW}}`, `- 13:30 전환까지: {{UNTIL}}`, `- 빌드 ${kst} · 커밋 ${commit} ${line(commitMsg, 60)}`, `- 루프 ${lastLoop}바퀴 · 상태 ${board?.status || (loopDone ? '종료' : lastLoop ? '가동' : '시작 전')}${boardActive ? ' · 진행 ' + boardActive : ''}`, '');
  out.push('## 항목', ...agent.map(a => `- [${a.done ? 'x' : ' '}] ${a.no}. ${line(a.text, 90)}`), '');
  out.push('## 최근 바퀴', ...(reviews.length ? reviews.slice(-6).map(r => `- 루프 ${r.n} ${r.verdict}: ${line(r.body, 140)}`) : ['- 없음']), '');
  out.push('## FIX / IMPOSSIBLE', `- FIX ${reviews.filter(r => r.verdict === 'FIX').length}건 / PASS ${reviews.filter(r => r.verdict === 'PASS').length}건`, ...(impossibleAgent.length ? impossibleAgent.map(l => `- IMPOSSIBLE: ${line(l.replace(/^- /, ''), 140)}`) : ['- IMPOSSIBLE 없음']), ...(warnings.length ? warnings.map(w => `- 경고: ${line(w)}`) : []), '');
  out.push('## decisions.md', ...(decisions.length ? decisions.map(l => `- ${line(l.replace(/^- /, ''), 140)}`) : ['- 없음']), '');
  out.push('## 사람 단계', `- ${humanDone}/${humanAll.length} 완료 · 다음: ${line(humanNow, 120)}`, '');
  out.push('## 사용량', `- Codex 토큰: 이번 바퀴 ${tokensThis.toLocaleString('en-US')} · 누적 ${tokensAll.toLocaleString('en-US')}`, `- Claude: 검토 $${reviewUsd.toFixed(2)} + 용어 $${termUsd.toFixed(2)} = $${totalUsd.toFixed(2)} · 바퀴당 $${perLoopUsd.toFixed(2)}`, '');
  out.push('## loop.log 끝', '```', ...(logTail.length ? logTail.slice(-12) : ['(비어 있음)']), '```');
  return out.join('\n');
})();
const html = `<!DOCTYPE html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="refresh" content="120">
<title>컷 태거 랄프 루프 상황판</title>
<style>
:root{--bg:#f4efe4;--ink:#1d1a16;--mute:#6b6155;--red:#b92a24;--line:#d8cfbd;--card:#fbf8f1;--ok:#2d7a3e;--warn:#b26a00}
@media(prefers-color-scheme:dark){:root{--bg:#171410;--ink:#efe8da;--mute:#a79c88;--red:#e0534c;--line:#3a3328;--card:#201c16;--ok:#6cc47f;--warn:#e0a640}}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font-family:-apple-system,"Apple SD Gothic Neo","Noto Sans KR",sans-serif;line-height:1.55;font-size:15px}
main{max-width:1180px;margin:0 auto;padding:28px 20px 80px}
header{display:flex;justify-content:space-between;align-items:baseline;gap:16px;flex-wrap:wrap;border-bottom:3px double var(--red);padding-bottom:10px;margin-bottom:18px}
h1{font-size:24px;margin:0;font-weight:900}header small{color:var(--mute)}
.bar{height:14px;background:var(--line);border:1px solid var(--ink);margin:6px 0 2px}.bar i{display:block;height:100%;background:var(--red)}
.roles{display:grid;grid-template-columns:repeat(3,1fr);gap:14px;margin:18px 0}
.role{background:var(--card);border:2px solid var(--ink);box-shadow:4px 4px 0 var(--red);padding:14px 16px}
.role h2{margin:0 0 4px;font-size:17px}.role .who{color:var(--mute);font-size:13px}.role .now{margin:8px 0 6px;font-weight:700}.role .meta{font-size:13px;color:var(--mute)}
h2.sec{font-size:18px;margin:28px 0 8px;border-left:5px solid var(--red);padding-left:10px}
table{width:100%;border-collapse:collapse;background:var(--card);font-size:14px}th,td{border:1px solid var(--line);padding:7px 9px;vertical-align:top;text-align:left}th{background:var(--bg)}
tr.done td{color:var(--mute)}tr.done td.st{color:var(--ok);font-weight:700}tr.now td.st{color:var(--red);font-weight:900}tr.now{background:rgba(185,42,36,.07)}td.st,td.no{white-space:nowrap;width:1%}td.ev{width:30%}
code{font-size:12.5px;background:var(--line);padding:0 4px}
.two{display:grid;grid-template-columns:1fr 1fr;gap:18px}ul{padding-left:18px;margin:4px 0 10px}li.done{color:var(--mute);text-decoration:line-through}h3{font-size:15px;margin:12px 0 2px}h3 small{color:var(--mute);font-weight:400}
.tl li{margin-bottom:4px}.tl .codex::before{content:"Codex ";color:var(--red);font-weight:700}.tl .claude::before{content:"Claude ";color:var(--ok);font-weight:700}
pre{background:var(--card);border:1px solid var(--line);padding:10px;font-size:12.5px;overflow:auto}
.empty{color:var(--mute);font-style:normal}
#copy{float:right;font:inherit;font-size:13px;font-weight:700;color:var(--ink);background:var(--card);border:2px solid var(--ink);padding:6px 10px;cursor:pointer;margin-left:12px}#copy:active{transform:translateY(1px)}#copy.ok{background:var(--ink);color:var(--card)}
.warn{display:none;background:var(--red);color:#fff;font-weight:700;padding:10px 14px;margin:-8px 0 14px;border:2px solid var(--ink)}.warn.on{display:block}.warn div{font-weight:400;margin-top:2px}
.clock{display:flex;gap:18px;flex-wrap:wrap;font-size:13px;color:var(--mute);margin:-8px 0 12px}.clock b{color:var(--ink)}.clock .late{color:var(--red);font-weight:900}
.pipe{background:var(--card);border:2px solid var(--ink);padding:10px 12px;margin:10px 0 4px;overflow:auto}
.pipe svg{width:100%;max-width:1140px;height:auto;display:block;font-family:inherit}
.pipe .node rect{fill:var(--bg);stroke:var(--ink);stroke-width:2}.pipe .node text{fill:var(--ink);font-size:13px}.pipe .node .sub{fill:var(--mute);font-size:11px}
.pipe .node.active rect{stroke:var(--red);stroke-width:3;fill:rgba(185,42,36,.10);animation:pulse 1.6s infinite}.pipe .node.active text{fill:var(--ink);font-weight:700}
.pipe .edge{stroke:var(--ink);stroke-width:1.6;fill:none;marker-end:url(#arr)}.pipe .edge.back{stroke:var(--red);stroke-dasharray:5 4}.pipe .elabel{fill:var(--mute);font-size:11px}
@keyframes pulse{0%,100%{stroke-opacity:1}50%{stroke-opacity:.35}}
.g2s{display:grid;grid-template-columns:repeat(3,1fr);gap:14px;margin:8px 0}
.g2{background:var(--card);border:1px solid var(--line);padding:10px}.g2 h3{margin:0 0 6px;font-size:14px;display:flex;justify-content:space-between}.g2 .badge{font-size:11px;padding:1px 7px;border:1px solid var(--ink)}.g2 .badge.on{background:var(--ok);color:#fff;border-color:var(--ok)}.g2 .badge.off{color:var(--mute)}
.lcd{background:#000;color:#39ff6a;font-family:ui-monospace,Menlo,monospace;font-size:12px;line-height:19px;padding:12px 14px;aspect-ratio:2/1;border-radius:4px;white-space:pre;overflow:hidden;box-shadow:inset 0 0 18px rgba(57,255,106,.12)}
.lcd.off{color:#1f6b35}.lcd .ghost{opacity:.55}
ul.files{columns:2;font-size:13px}ul.files li{list-style:none;color:var(--mute)}ul.files li.yes{color:var(--ok)}
@media(max-width:800px){.g2s{grid-template-columns:1fr}ul.files{columns:1}}
@media(max-width:800px){.roles,.two{grid-template-columns:1fr}}
</style></head><body><main>
<header><h1>컷 태거 랄프 루프 상황판 <button id="copy" type="button" title="현재 상태를 마크다운으로 클립보드에 복사">📋 검수용 상태 복사</button></h1><small>빌드 ${kst} · 커밋 ${esc(commit)} ${esc(commitMsg.slice(0, 60))} · 2분마다 새로 고침 · <a href="https://github.com/verdecabron/g2-cut-tagger">저장소</a></small></header>

<div id="warn" class="warn${warnings.length ? ' on' : ''}">${warnings.length ? '경고' : ''}${warnings.map(w => `<div>${esc(w)}</div>`).join('')}<div id="warn-stale" hidden></div></div>
<div class="clock"><span>마지막 갱신 후 <b id="elapsed">계산 중</b></span><span>13:30 전환까지 <b id="until">계산 중</b></span><span>루프 ${loopRunning ? '가동 중' : loopDone ? '종료' : '시작 전'}</span></div>
<div><b>에이전트 항목 ${agentDone}/${agent.length} (${pct}%)</b> · 사람 단계 ${humanDone}/${humanAll.length} · 루프 ${lastLoop}바퀴 · 검토 FIX ${fixCount}/${reviews.length}
<div class="bar"><i style="width:${pct}%"></i></div></div>

<div class="roles">
<div class="role"><h2>Codex</h2><div class="who">구현. 한 바퀴에 항목 하나, 25분 상한, 샌드박스 안</div><div class="now">${esc(codexNow)}</div><div class="meta">끝낸 항목 ${agentDone} · 변경 기록 ${changelog.length}줄 · IMPOSSIBLE ${impossibleAgent.length}건</div><div class="meta">토큰 이번 바퀴 ${tokensThis.toLocaleString('en-US')} · 누적 ${tokensAll.toLocaleString('en-US')}</div></div>
<div class="role"><h2>Claude</h2><div class="who">교차 검토(바퀴마다 diff와 테스트 출력), 용어 풀이와 풀었나 판정</div><div class="now">${esc(claudeNow)}</div><div class="meta">검토 ${reviews.length}회 (PASS ${reviews.filter(r => r.verdict === 'PASS').length} · FIX ${fixCount}) · 비용 검토 $${reviewUsd.toFixed(2)} + 용어 $${termUsd.toFixed(2)} = $${totalUsd.toFixed(2)} · 바퀴당 $${perLoopUsd.toFixed(2)}</div></div>
<div class="role"><h2>사람</h2><div class="who">바깥 루프. 제약을 정하고, 13:30에 읽고, 14:30에 멈추고, 제출한다</div><div class="now">${esc(humanNow)}</div><div class="meta">사람 단계 ${humanDone}/${humanAll.length}</div></div>
</div>

<h2 class="sec">파이프라인 (지금 어디에 있나)</h2>
<div class="pipe"><svg viewBox="0 0 1140 190" role="img" aria-label="루프 파이프라인">
<defs><marker id="arr" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5L0 10z" fill="currentColor"/></marker></defs>
<g class="node${act('human')}" transform="translate(10,40)"><rect width="150" height="70" rx="3"/><text x="12" y="26">사람 · 바깥 루프</text><text class="sub" x="12" y="46">fix_plan 제약, 13:30 점검</text><text class="sub" x="12" y="62">14:30 STOP, 제출</text></g>
<g class="node${act('codex')}" transform="translate(205,40)"><rect width="170" height="70" rx="3"/><text x="12" y="26">Codex · 구현</text><text class="sub" x="12" y="46">${esc(short(current ? current.no + '번 ' + current.text : '남은 항목 없음', 17))}</text><text class="sub" x="12" y="62">샌드박스, 25분 상한</text></g>
<g class="node${act('test')}" transform="translate(420,40)"><rect width="150" height="70" rx="3"/><text x="12" y="26">npm test · check-good</text><text class="sub" x="12" y="46">GOOD.md 자동 점검</text><text class="sub" x="12" y="62">FAIL이면 같은 바퀴에서 고침</text></g>
<g class="node${act('review')}" transform="translate(615,40)"><rect width="170" height="70" rx="3"/><text x="12" y="26">Claude · 교차 검토</text><text class="sub" x="12" y="46">diff와 테스트 출력을 판정</text><text class="sub" x="12" y="62">FIX ${fixCount} / ${reviews.length}</text></g>
<g class="node${act('push')}" transform="translate(830,40)"><rect width="130" height="70" rx="3"/><text x="12" y="26">커밋 · 푸시</text><text class="sub" x="12" y="46">바퀴마다 1커밋</text><text class="sub" x="12" y="62">${pushes}회</text></g>
<g class="node" transform="translate(1000,40)"><rect width="130" height="70" rx="3"/><text x="12" y="26">Vercel 상황판</text><text class="sub" x="12" y="46">이 페이지</text><text class="sub" x="12" y="62">2분 안 갱신</text></g>
<path class="edge" d="M160 75H203"/><path class="edge" d="M375 75H418"/><path class="edge" d="M570 75H613"/><path class="edge" d="M785 75H828"/><path class="edge" d="M960 75H998"/>
<path class="edge back" d="M700 110V150H290V112"/><text class="elabel" x="470" y="146">판정 FIX → 다음 바퀴 첫 일로 고침</text>
<path class="edge back" d="M895 110V170H85V112"/><text class="elabel" x="300" y="166">다음 항목 · 두 바퀴 연속 못 끝내면 IMPOSSIBLE.md에 적고 넘어감</text>
</svg></div>

<h2 class="sec">G2 화면이 지금 어디까지 구현됐나</h2>
<div class="g2s">${g2.map(p => `<div class="g2"><h3><span>${esc(p.name)} <small style="color:var(--mute)">항목 ${p.item}</small></span><span class="badge ${p.done ? 'on' : 'off'}">${p.done ? '코드 있음' : '미구현 · 사양만'}</span></h3><div class="lcd${p.done ? '' : ' off'}">${p.lines.map(l => esc(l)).join('\n')}</div></div>`).join('')}</div>
<p class="empty">화면은 576×288 녹색 단색, 한 줄 27px입니다. 위 글은 확정 사양의 예시이고, 항목이 끝나면 초록 배지로 바뀝니다. 호스트 모드는 첫 화면에서 고르며 주소 파라미터가 아닙니다. PD 화면에는 풀이·판정 글자가 없고(가편집 속도), 풀이와 풀었나 판정은 호스트 화면의 일입니다(좋은 콘텐츠). 용어 마커는 전사와 판정으로 릴레이가 자동으로 만듭니다.</p>
<ul class="files">${fileRows}</ul>

<h2 class="sec">에이전트 항목 (fix_plan 순서 = 실행 순서)</h2>
<table><thead><tr><th>상태</th><th>#</th><th>항목</th><th>끝났다는 증거</th></tr></thead><tbody>${itemRows}</tbody></table>

<div class="two">
<div><h2 class="sec">바퀴별 기록</h2>${timeline.length ? `<ul class="tl">${timeline.map(x => `<li class="${x.k}">${md(x.t)}</li>`).join('')}</ul>` : '<p class="empty">아직 바퀴가 돌지 않았습니다.</p>'}
<h2 class="sec">결정 기록 (decisions.md 끝 12줄)</h2>${decisions.length ? `<ul>${decisions.map(d => `<li>${md(d.replace(/^- /, ''))}</li>`).join('')}</ul>` : '<p class="empty">없음</p>'}
<h2 class="sec">IMPOSSIBLE (에이전트가 적은 것)</h2>${impossibleAgent.length ? `<ul>${impossibleAgent.map(d => `<li>${md(d.replace(/^- /, ''))}</li>`).join('')}</ul>` : '<p class="empty">없음</p>'}</div>
<div><h2 class="sec">사람 단계</h2>${humanBlocks}
<h2 class="sec">loop.log 끝</h2><pre>${esc(logTail.join('\n') || '(비어 있음)')}</pre></div>
</div>
<script>
(function(){
  var built=new Date(${JSON.stringify(builtAtIso)}).getTime(), running=${loopRunning ? 'true' : 'false'};
  var el=document.getElementById('elapsed'), un=document.getElementById('until'), warn=document.getElementById('warn'), stale=document.getElementById('warn-stale');
  function kstParts(d){ var k=new Date(d.getTime()+9*3600e3); return {h:k.getUTCHours(), m:k.getUTCMinutes(), day:k.toISOString().slice(0,10)}; }
  function tick(){
    var now=new Date(), mins=Math.max(0,Math.floor((now.getTime()-built)/60000));
    el.textContent=(mins>=60?Math.floor(mins/60)+'시간 ':'')+(mins%60)+'분 경과';
    var p=kstParts(now), afterStart=(p.h>11)||(p.h===11&&p.m>=30), late=running&&afterStart&&mins>=30;
    el.className=late?'late':'';
    stale.hidden=!late; stale.textContent=late?'루프 가동 중인데 '+mins+'분째 갱신이 없다. 노트북을 본다(가재 탈).':'';
    if(late) warn.classList.add('on'); else if(!${warnings.length ? 'true' : 'false'}) warn.classList.remove('on');
    var target=new Date('2026-12-15T13:30:00+09:00').getTime(), left=Math.floor((target-now.getTime())/60000);
    un.textContent=left>0?(Math.floor(left/60)+'시간 '+(left%60)+'분'):'지남 (5·6 전환)';
  }
  tick(); setInterval(tick,30000);
  var btn=document.getElementById('copy');
  btn.addEventListener('click', function(){
    var k=kstParts(new Date()), nowS=k.day+' '+String(k.h).padStart(2,'0')+':'+String(k.m).padStart(2,'0')+' KST';
    var text=document.getElementById('md').textContent.replace('{{NOW}}', nowS).replace('{{UNTIL}}', un.textContent).replace('{{ELAPSED}}', el.textContent);
    function legacy(){ var ta=document.createElement('textarea'); ta.value=text; ta.setAttribute('readonly',''); ta.style.cssText='width:100%;height:240px;margin:8px 0;font:13px/1.4 monospace'; btn.closest('header').after(ta); ta.focus(); ta.select(); ta.setSelectionRange(0, text.length); var ok=false; try{ ok=document.execCommand('copy'); }catch(e){} if(ok){ ta.remove(); } return ok; }
    function done(ok){ btn.textContent=ok?'✅ 복사됨':'❌ 자동 복사 실패 · 아래 상자를 길게 눌러 복사'; btn.classList.toggle('ok',ok); setTimeout(function(){btn.textContent='📋 검수용 상태 복사'; btn.classList.remove('ok');},2500); }
    if(navigator.clipboard&&window.isSecureContext){ navigator.clipboard.writeText(text).then(function(){done(true)},function(){done(legacy())}); } else { done(legacy()); }
  });
})();
</script>
<script id="md" type="text/plain">${reviewMd.replace(/<\/script/gi, '<\\/script')}</script>
</main></body></html>`;
mkdirSync('status', { recursive: true });
writeFileSync('status/index.html', html);
console.log(`status/index.html: 항목 ${agentDone}/${agent.length}, 사람 ${humanDone}/${humanAll.length}, 루프 ${lastLoop}, 검토 ${reviews.length}`);

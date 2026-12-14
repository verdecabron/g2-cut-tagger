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
const loopNums = [...log.matchAll(/루프 (\d+)$/gm)].map(m => +m[1]);
const lastLoop = loopNums.length ? Math.max(...loopNums) : 0;
const logTail = log.split('\n').filter(Boolean).slice(-8);
const loopDone = /계획 완료|STOP 파일|루프 종료/.test(log.split('\n').slice(-3).join('\n'));
const changelog = rd('ralph/changelog.md').split('\n').filter(l => /^-? ?루프 \d+/.test(l.trim()) || /^\| ?\d+/.test(l)).map(l => l.replace(/^- /, ''));
const reviews = existsSync('ralph/reviews') ? readdirSync('ralph/reviews').filter(f => /^loop-\d+\.md$/.test(f)).map(f => {
  const n = +f.match(/\d+/)[0]; const t = rd('ralph/reviews/' + f); const first = t.split('\n')[0] || '';
  return { n, verdict: /FIX/.test(first) ? 'FIX' : /PASS/.test(first) ? 'PASS' : 'SKIP', first, body: t.split('\n').slice(1, 6).join(' ') };
}).sort((a, b) => a.n - b.n) : [];
const fixCount = reviews.filter(r => r.verdict === 'FIX').length;
const decisions = rd('ralph/decisions.md').split('\n').filter(l => /^- /.test(l) || /^\d{2}:\d{2}/.test(l)).slice(-12);
const impossibleAgent = (rd('ralph/IMPOSSIBLE.md').split('## 사람이 적는 곳')[0].split('## 에이전트가 적는 곳')[1] || '').split('\n').filter(l => /^- /.test(l));
const usage = rd('ralph/usage.jsonl').split('\n').filter(Boolean).map(l => { try { return JSON.parse(l); } catch { return null; } }).filter(Boolean);
const usd = who => usage.filter(u => (u.who || '').startsWith(who)).reduce((s, u) => s + (u.usd || 0), 0);
const reviewUsd = usd('review'), termUsd = usd('term') + usd('judge') + usd('explain');

// 역할별 "지금"
const codexNow = loopDone ? '루프 끝' : lastLoop ? `루프 ${lastLoop} · ${current ? `${current.no}번 ${current.text.slice(0, 40)}` : '남은 항목 없음'}` : '아직 시작 전 (11:30 예정)';
const lastReview = reviews.at(-1);
const claudeNow = lastReview ? `루프 ${lastReview.n} 검토 → ${lastReview.verdict}` : '첫 바퀴 끝나면 검토 시작';
const humanNext = humanSecs.flatMap(s => s.human.map(h => ({ ...h, sec: s.title }))).find(h => !h.done);
const humanNow = humanNext ? `${humanNext.sec} · ${humanNext.text.slice(0, 60)}` : '남은 사람 단계 없음';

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
@media(max-width:800px){.roles,.two{grid-template-columns:1fr}}
</style></head><body><main>
<header><h1>컷 태거 랄프 루프 상황판</h1><small>빌드 ${kst} · 커밋 ${esc(commit)} ${esc(commitMsg.slice(0, 60))} · 2분마다 새로 고침 · <a href="https://github.com/verdecabron/g2-cut-tagger">저장소</a></small></header>

<div><b>에이전트 항목 ${agentDone}/${agent.length} (${pct}%)</b> · 사람 단계 ${humanDone}/${humanAll.length} · 루프 ${lastLoop}바퀴 · 검토 FIX ${fixCount}/${reviews.length}
<div class="bar"><i style="width:${pct}%"></i></div></div>

<div class="roles">
<div class="role"><h2>Codex</h2><div class="who">구현. 한 바퀴에 항목 하나, 25분 상한, 샌드박스 안</div><div class="now">${esc(codexNow)}</div><div class="meta">끝낸 항목 ${agentDone} · 변경 기록 ${changelog.length}줄 · IMPOSSIBLE ${impossibleAgent.length}건</div></div>
<div class="role"><h2>Claude</h2><div class="who">교차 검토(바퀴마다 diff와 테스트 출력), 용어 풀이와 풀었나 판정</div><div class="now">${esc(claudeNow)}</div><div class="meta">검토 ${reviews.length}회 (PASS ${reviews.filter(r => r.verdict === 'PASS').length} · FIX ${fixCount}) · 비용 검토 $${reviewUsd.toFixed(2)} + 용어 $${termUsd.toFixed(2)}</div></div>
<div class="role"><h2>사람</h2><div class="who">바깥 루프. 제약을 정하고, 13:30에 읽고, 14:30에 멈추고, 제출한다</div><div class="now">${esc(humanNow)}</div><div class="meta">사람 단계 ${humanDone}/${humanAll.length}</div></div>
</div>

<h2 class="sec">에이전트 항목 (fix_plan 순서 = 실행 순서)</h2>
<table><thead><tr><th>상태</th><th>#</th><th>항목</th><th>끝났다는 증거</th></tr></thead><tbody>${itemRows}</tbody></table>

<div class="two">
<div><h2 class="sec">바퀴별 기록</h2>${timeline.length ? `<ul class="tl">${timeline.map(x => `<li class="${x.k}">${md(x.t)}</li>`).join('')}</ul>` : '<p class="empty">아직 바퀴가 돌지 않았습니다.</p>'}
<h2 class="sec">결정 기록 (decisions.md 끝 12줄)</h2>${decisions.length ? `<ul>${decisions.map(d => `<li>${md(d.replace(/^- /, ''))}</li>`).join('')}</ul>` : '<p class="empty">없음</p>'}
<h2 class="sec">IMPOSSIBLE (에이전트가 적은 것)</h2>${impossibleAgent.length ? `<ul>${impossibleAgent.map(d => `<li>${md(d.replace(/^- /, ''))}</li>`).join('')}</ul>` : '<p class="empty">없음</p>'}</div>
<div><h2 class="sec">사람 단계</h2>${humanBlocks}
<h2 class="sec">loop.log 끝</h2><pre>${esc(logTail.join('\n') || '(비어 있음)')}</pre></div>
</div>
</main></body></html>`;
mkdirSync('status', { recursive: true });
writeFileSync('status/index.html', html);
console.log(`status/index.html: 항목 ${agentDone}/${agent.length}, 사람 ${humanDone}/${humanAll.length}, 루프 ${lastLoop}, 검토 ${reviews.length}`);

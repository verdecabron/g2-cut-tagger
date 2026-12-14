import { execFile } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { promisify } from 'node:util';
import { runInNewContext } from 'node:vm';

const root = fileURLToPath(new URL('.', import.meta.url));
const run = promisify(execFile);
const baseline = process.argv.includes('--baseline');
const control = process.argv.includes('--negative-control');
const domModel = process.argv.includes('--dom-model');
const caseFile = process.argv.find(arg => arg.startsWith('--cases='))?.slice(8) ?? 'cases.json';
const cases = JSON.parse(await readFile(join(root, caseFile), 'utf8'));
const prior = name => new URL('../g2-minimal/' + name, import.meta.url);
let html;

if (baseline) {
  const { build } = await import('../../app/node_modules/esbuild/lib/main.js');
  const result = await build({
    entryPoints: [fileURLToPath(prior('demo-source.js'))],
    bundle: true, write: false, format: 'esm', platform: 'browser',
    define: {
      __FIXTURES__: JSON.stringify(cases.map(({ id, text }) => ({ id, input: text }))),
      __CONTEXT__: 'true',
      __BRIDGE__: 'false',
    },
  });
  html = (await readFile(prior('shell.html'), 'utf8')).replace('/* OFFLINE_BUNDLE */', () => result.outputFiles[0].text);
} else {
  html = await readFile(join(root, 'demo.html'), 'utf8');
}

function exercise(cases, control) {
  const input = document.querySelector('#utterance');
  const lens = document.querySelector('#lens');
  const tap = document.querySelector('#tap');
  const reset = document.querySelector('#reset');
  const initialBlank = lens.textContent === '';
  const results = cases.map(({ id, text, topic, line: expected }, index) => {
    const select = input instanceof HTMLSelectElement;
    input.value = select ? id : text;
    input.dispatchEvent(new Event(select ? 'change' : 'input'));
    const before = lens.textContent;
    tap.click();
    if (control && index === 0) lens.textContent = '전혀 다른 주제는 어땠어?';
    const line = lens.textContent;
    tap.click();
    const repeated = lens.textContent === line;
    const valid = expected !== undefined ? line === expected : topic
      ? line.includes(topic) && [...line].length <= 24 && /^[^\r\n?]+\?$/.test(line)
      : line === '';
    return { id, text, topic: topic ?? null, line, before, repeated, valid };
  });
  reset.click();
  const resetBlank = lens.textContent === '' && input.value === '';
  tap.click();
  document.body.dataset.check = encodeURIComponent(JSON.stringify({
    initialBlank, resetBlank, afterResetBlank: lens.textContent === '', results,
  }));
}

const script = '<script type="module">(' + exercise + ')(' + JSON.stringify(cases).replaceAll('<', '\\u003c') + ',' + control + ')</script>';
async function runBrowser() {
  const temp = await mkdtemp(join(tmpdir(), 'mud-conversation-'));
  try {
    const file = join(temp, 'test.html');
    await writeFile(file, html.replace('</body>', () => script + '</body>'));
    const { stdout } = await run('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', [
      '--headless', '--no-first-run', '--no-default-browser-check', '--disable-background-networking',
      '--disable-sync', '--disable-component-update', '--disable-extensions',
      '--user-data-dir=' + join(temp, 'profile'), '--dump-dom', pathToFileURL(file).href,
    ], { timeout: 30_000, maxBuffer: 500_000 });
    const serialized = stdout.match(/data-check="([^"]+)"/)?.[1];
    if (!serialized) throw new Error('Chrome에서 DOM 검증 결과를 받지 못했습니다.');
    return serialized;
  } finally {
    await rm(temp, { recursive: true, force: true });
  }
}

async function runDomModel() {
  class Element extends EventTarget {
    value = '';
    textContent = '';
    click() { this.dispatchEvent(new Event('click')); }
  }
  class Select extends Element {
    add() {}
    set selectedIndex(index) {
      if (index === 0) this.value = '';
    }
  }
  const ids = Object.fromEntries(
    ['utterance', 'lens', 'tap', 'reset', 'status'].map(id => ['#' + id, new Element()]),
  );
  if (baseline) ids['#utterance'] = new Select();
  const document = new EventTarget();
  document.querySelector = id => ids[id];
  document.body = { dataset: {} };
  const source = html.match(/<script type="module">([\s\S]*?)<\/script>/)?.[1];
  if (!source) throw new Error('HTML에서 데모 스크립트를 찾지 못했습니다.');
  const context = {
    document, location: { search: '' }, URLSearchParams, Event,
    HTMLSelectElement: Select, Option: class {}, cases, control,
  };
  await runInNewContext('(async () => {' + source + '\n})()', context);
  runInNewContext('(' + exercise + ')(cases, control)', context);
  return document.body.dataset.check;
}

const serialized = domModel ? await runDomModel() : await runBrowser();
const report = JSON.parse(decodeURIComponent(serialized));
const passed = report.results.filter(row => row.valid && !row.before && row.repeated).length;
console.log(JSON.stringify({
  mode: baseline ? 'baseline' : 'prototype',
  runtime: domModel ? 'DOM event model' : 'Chrome',
  caseFile, passed, total: cases.length, ...report,
}, null, 2));
if (!report.initialBlank || !report.resetBlank || !report.afterResetBlank || passed !== cases.length) process.exitCode = 1;

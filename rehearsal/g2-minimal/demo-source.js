import {
  CreateStartUpPageContainer, OsEventTypeList, TextContainerProperty,
  TextContainerUpgrade, waitForEvenAppBridge,
} from '../../app/node_modules/@evenrealities/even_hub_sdk/dist/index.js';

const parameters = new URLSearchParams(location.search);
const selection = document.querySelector('#utterance');
const lens = document.querySelector('#lens');
const fixtures = __FIXTURES__;
let sendToLens = () => {};
let prepared = '';
for (const fixture of fixtures) selection.add(new Option(fixture.input, fixture.id));

function lineFor(utterance) {
  if (!__CONTEXT__) return '';
  if (/(?:네|니)\s*(?:거|것|몫)까지.{0,20}(?:싸|챙겨)/.test(utterance)) return '내 몫까지 챙겨줘서 고마워.';
  if (/우산.{0,10}(?:가져|챙겨)/.test(utterance)) return '우산 챙겨줘서 고마워.';
  return '';
}

function render(line) {
  lens.textContent = line;
  sendToLens(line);
}
function changeScene() {
  prepared = lineFor(fixtures.find(item => item.id === selection.value)?.input || '');
  render('');
}
function tap() { render(prepared); }

selection.addEventListener('change', changeScene);
document.querySelector('#tap').addEventListener('click', tap);
document.querySelector('#reset').addEventListener('click', () => {
  selection.selectedIndex = 0;
  changeScene();
});
document.addEventListener('keydown', event => {
  if (event.code === 'Space' && event.target === document.body && !event.repeat) {
    event.preventDefault();
    tap();
  }
});
if (parameters.get('case')) {
  selection.value = parameters.get('case');
  changeScene();
}

async function attachG2(bridge) {
  const identity = { containerID: 1, containerName: 'mud-line' };
  const result = await bridge.createStartUpPageContainer(new CreateStartUpPageContainer({
    containerTotalNum: 1,
    textObject: [new TextContainerProperty({
      ...identity, xPosition: 24, yPosition: 118, width: 528, height: 52,
      paddingLength: 4, content: ' ', isEventCapture: 1,
    })],
  }));
  if (result !== 0) throw Error('G2 초기 화면 생성 실패');
  let queue = Promise.resolve();
  let revision = 0;
  let previousWrite = -120;
  sendToLens = line => {
    const latest = ++revision;
    queue = queue.then(async () => {
      const wait = 120 - (performance.now() - previousWrite);
      if (wait > 0) await new Promise(resolve => setTimeout(resolve, wait));
      if (latest !== revision) return;
      previousWrite = performance.now();
      const ok = await bridge.textContainerUpgrade(new TextContainerUpgrade({
        ...identity, content: line || ' ',
      }));
      if (!ok) throw Error('G2 화면 갱신 실패');
      console.log('MUD_G2_DISPLAY', JSON.stringify(line));
    }).catch(error => {
      document.querySelector('#status').textContent = error.message;
    });
    return queue;
  };
  bridge.onEvenHubEvent(({sysEvent}) => {
    if (sysEvent && (sysEvent.eventType ?? OsEventTypeList.CLICK_EVENT) === OsEventTypeList.CLICK_EVENT) tap();
  });
  console.log('MUD_G2_READY');
  return () => queue;
}

if (__BRIDGE__ && parameters.has('g2')) {
  waitForEvenAppBridge().then(attachG2).catch(error => {
    document.querySelector('#status').textContent = error.message;
  });
}

if (parameters.has('verify')) {
  const checks = {};
  const display = () => lens.textContent;
  const choose = id => {
    selection.value = id;
    selection.dispatchEvent(new Event('change'));
  };
  const press = () => document.querySelector('#tap').click();
  const initial = display() === '';
  choose('food');
  checks.blank = initial && display() === '';
  if (__CONTEXT__) {
    const actual = fixtures.map(fixture => {
      choose(fixture.id);
      const blankBeforeTap = display() === '';
      press();
      return { id: fixture.id, blankBeforeTap, line: display() };
    });
    checks.context = actual.every((result, index) =>
      result.blankBeforeTap && result.line === fixtures[index].line
    );
    checks.blank &&= actual.every(result => result.blankBeforeTap);
    checks.outputs = actual;
  }
  if (__BRIDGE__) {
    const content = [];
    let g2Tap;
    choose('food');
    const drain = await attachG2({
      async createStartUpPageContainer(spec) { content.push(spec.textObject[0].content.trim()); return 0; },
      onEvenHubEvent(handler) { g2Tap = handler; },
      async textContainerUpgrade(spec) { content.push(spec.content.trim()); return true; },
    });
    const startBlank = display() === '' && content[0] === '';
    g2Tap({sysEvent: {eventSource: 1}});
    await drain();
    const matched = display() === fixtures[0].line && content.at(-1) === fixtures[0].line;
    g2Tap({sysEvent: {eventType: 0}});
    await drain();
    const repeated = content.at(-1) === fixtures[0].line && display() === fixtures[0].line;
    document.querySelector('#reset').click();
    await drain();
    checks.bridge = startBlank && matched && repeated && display() === '' && content.at(-1) === '';
  }
  document.querySelector('#report').dataset.result = encodeURIComponent(JSON.stringify(checks));
}

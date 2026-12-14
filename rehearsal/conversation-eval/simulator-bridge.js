import {
  CreateStartUpPageContainer, OsEventTypeList, TextContainerProperty,
  TextContainerUpgrade, waitForEvenAppBridge,
} from '@evenrealities/even_hub_sdk';

const input = document.querySelector('#utterance');
const output = document.querySelector('#lens');
const tap = document.querySelector('#tap');
const reset = document.querySelector('#reset');
const identity = { containerID: 1, containerName: 'conversation-question' };
const bridge = await waitForEvenAppBridge();
const result = await bridge.createStartUpPageContainer(new CreateStartUpPageContainer({
  containerTotalNum: 1,
  textObject: [new TextContainerProperty({
    ...identity, xPosition: 24, yPosition: 118, width: 528, height: 52,
    paddingLength: 4, content: ' ', isEventCapture: 1,
  })],
}));
if (result !== 0) throw new Error('G2 startup failed');

let pending = Promise.resolve();
let revision = 0;
let lastWrite = -120;
let step = 0;

function render(line) {
  const next = ++revision;
  const currentStep = step;
  pending = pending.then(async () => {
    const delay = 120 - (performance.now() - lastWrite);
    if (delay > 0) await new Promise(resolve => setTimeout(resolve, delay));
    if (next !== revision) return;
    lastWrite = performance.now();
    const ok = await bridge.textContainerUpgrade(new TextContainerUpgrade({
      ...identity, content: line || ' ',
    }));
    if (!ok) throw new Error('G2 text update failed');
    console.log('MUD_FRAME ' + JSON.stringify({ step: currentStep, line, mirror: output.textContent }));
  }).catch(error => console.error(error.message));
}

input.addEventListener('input', () => render(''));
reset.addEventListener('click', () => render(''));
tap.addEventListener('click', () => render(output.textContent));
bridge.onEvenHubEvent(({ sysEvent }) => {
  if (sysEvent && (sysEvent.eventType ?? OsEventTypeList.CLICK_EVENT) === OsEventTypeList.CLICK_EVENT) {
    tap.click();
  }
});

if (new URLSearchParams(location.search).has('verify')) {
  const events = new EventSource('/fixture');
  events.onmessage = ({ data }) => {
    const command = JSON.parse(data);
    step = command.step;
    if (command.reset) reset.click();
    else {
      input.value = command.text;
      input.dispatchEvent(new Event('input'));
    }
  };
}
console.log('MUD_SERVICE_READY');

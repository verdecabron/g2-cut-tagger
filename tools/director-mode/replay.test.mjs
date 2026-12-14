import assert from 'node:assert/strict'
import test from 'node:test'
import { buildReplay, findQuestion, loadLiveScene, loadReplay, parseSrt } from './replay.mjs'

const cues = (...text) => text.map(t => ({ text: t }))

test('asks about an omitted reference or unit and leaves specified measurements quiet', () => {
  assert.equal(findQuestion(cues('단백질 함량은 40%입니다.'), cues('단백질 함량은 40%입니다.')).kind, 'denominator')
  assert.equal(findQuestion(cues('단백질 함량은 40%입니다.'), cues('건조 기준으로 봅니다.', '단백질 함량은 40%입니다.')), null)
  assert.equal(findQuestion(cues('단백질 함량이 50%라면요.'), cues('단백질 함량이 50%라면요.')), null)
  assert.equal(findQuestion(cues('온도는 24입니다.'), cues('온도는 24입니다.')).kind, 'unit')
  assert.equal(findQuestion(cues('온도는 24도입니다.'), cues('온도는 24도입니다.')), null)
  const split = '길이는 10'
  assert.equal(findQuestion(cues(split, '센티미터입니다.'), cues(split, '센티미터입니다.')), null)
  const length = { text: '길이는 10 정도예요.' }
  assert.equal(findQuestion([length], [{ text: '길이 단위는 센티미터입니다.' }, length]), null)
  assert.equal(findQuestion(cues('2026년에 세 번 만났어요.'), cues('2026년에 세 번 만났어요.')), null)
  const intake = '하루에 몸무게 1kg당 1g이고 총 65g입니다.'
  assert.equal(findQuestion(cues(intake), cues(intake)).kind, 'body-weight')
  assert.equal(findQuestion(cues(intake), cues('체중 65kg 기준으로 봅니다.', intake)), null)
})

test('replay uses only completed lines and suppresses immediate repeated alerts', () => {
  const source = '1\n00:00:29,000 --> 00:00:31,000\n온도는 24입니다.\n\n2\n00:01:01,000 --> 00:01:02,000\n온도는 24입니다.'
  assert.deepEqual(buildReplay(parseSrt(source)).map(x => x.kind), [null, 'unit', null])
})

test('local sample replays 47 windows and only emits eligible short questions', () => {
  const windows = loadReplay()
  const positive = windows.filter(x => x.kind)
  assert.equal(windows.length, 47)
  assert.deepEqual(positive.map(({ end, question }) => [end, question]), [
    [450_000, '한 마리 몇 그램으로 잡았어요?'],
    [750_000, '60g은 체중 몇 kg 기준인가요?'],
  ])
  assert.equal(windows.find(window => window.end === 420_000).question, '')
  assert.ok(positive.every(x => x.question.length <= 24 && x.question.endsWith('?')))
  assert.ok(windows.filter(x => !x.kind).every(x => x.question === ''))
})


test('live replay waits for completed calculation cues in both scenes', () => {
  for (const [id, expected] of [
    ['portion', { end: 424_093, question: '한 마리 몇 그램으로 잡았어요?' }],
    ['body', { end: 741_304, question: '60g은 체중 몇 kg 기준인가요?' }],
  ]) {
    const scene = loadLiveScene(id)
    assert.ok(scene.events.every(Number.isInteger))
    assert.deepEqual(scene.events.map(end => loadLiveScene(id, end)).filter(x => x.question), [expected])
    assert.equal(loadLiveScene(id, expected.end - 1), null)
  }
})

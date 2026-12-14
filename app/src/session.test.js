import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import config from '../vite.config.js'
import { demoDialogue, demoNextUtterance } from './demo.js'

test('session retains an explicit memory per person and invalidates the previous display', async (t) => {
  t.mock.method(globalThis, 'fetch', (_url, { body }) => {
    const { savedUtterance } = JSON.parse(JSON.parse(body).input)
    const text = savedUtterance ? '무슨 도예 수업 들어?\n오늘 뭐 묵었어?' : '오늘 뭐 묵었어?'
    return Response.json({
      status: 'completed',
      output: [{ type: 'message', role: 'assistant', content: [{ type: 'output_text', text }] }],
    })
  })
  const key = process.env.OPENAI_API_KEY
  process.env.OPENAI_API_KEY = 'test-key'
  t.after(() => {
    if (key === undefined) delete process.env.OPENAI_API_KEY
    else process.env.OPENAI_API_KEY = key
  })

  let handle
  config.plugins[0].configureServer({ middlewares: { use(_mount, handler) { handle = handler } } })
  let current
  let closeEvents
  await handle({ method: 'GET', url: '/events' }, {
    writeHead() {},
    write(value) { current = JSON.parse(value.slice('data: '.length)) },
    on(_event, callback) { closeEvents = callback },
  })
  t.after(closeEvents)

  async function post(url, data) {
    let status
    let body
    await handle({
      method: 'POST',
      url,
      headers: { 'content-type': 'application/json' },
      async *[Symbol.asyncIterator]() { yield Buffer.from(JSON.stringify(data)) },
    }, {
      writeHead(code) { status = code },
      end(value) { body = JSON.parse(value) },
    })
    return { status, body }
  }

  const before = (await post('/input', { profile: 'mom', input: demoNextUtterance })).body
  assert.deepEqual(before.memories, {})
  assert.deepEqual((await post('/candidate', before)).body.questions, ['오늘 뭐 묵었어?'])
  assert.equal(current.comparison, null)
  assert.equal((await post('/shown', { revision: before.revision, index: 0 })).status, 200)
  assert.deepEqual(current.comparison, {
    profile: 'mom', input: demoNextUtterance, before: '오늘 뭐 묵었어?', memory: '', after: '',
  })
  assert.equal((await post('/memory', { revision: before.revision, index: 3 })).status, 400)

  const after = (await post('/memory', { revision: before.revision, index: 0 })).body
  assert.equal(after.input, before.input)
  assert.equal(after.visible, '')
  assert.equal(after.memories.mom, demoDialogue[0])
  assert.deepEqual(after.comparison, {
    profile: 'mom', input: demoNextUtterance, before: '오늘 뭐 묵었어?', memory: demoDialogue[0], after: '',
  })
  assert.equal((await post('/shown', { revision: before.revision, index: 0 })).status, 409)
  assert.deepEqual((await post('/candidate', after)).body.questions,
    ['무슨 도예 수업 들어?', '오늘 뭐 묵었어?'])
  assert.equal(current.comparison.after, '')
  assert.equal((await post('/shown', { revision: after.revision, index: 0 })).status, 200)
  const completed = current.comparison
  assert.equal(completed.after, '무슨 도예 수업 들어?')
  assert.equal((await post('/shown', { revision: after.revision, index: 1 })).status, 200)
  assert.equal(current.visible, '오늘 뭐 묵었어?')
  assert.deepEqual(current.comparison, completed)

  const renamed = (await post('/profile', { revision: after.revision, label: '누나' })).body
  assert.equal(renamed.profiles.mom, '누나')
  assert.equal(renamed.memories.mom, demoDialogue[0])
  assert.deepEqual(renamed.comparison, completed)

  const reselection = (await post('/memory', { revision: renamed.revision, index: 1 })).body
  assert.deepEqual(reselection.comparison, { ...completed, memory: demoDialogue[1], after: '' })

  const friend = (await post('/input', { profile: 'dad', input: demoNextUtterance })).body
  assert.equal(friend.comparison, null)
  assert.deepEqual((await post('/candidate', friend)).body.questions, ['오늘 뭐 묵었어?'])
  assert.equal((await post('/shown', { revision: friend.revision, index: 0 })).status, 200)
  const changed = (await post('/input', { profile: 'dad', input: '다른 말' })).body
  assert.equal(changed.comparison, null)
  await post('/candidate', changed)
  await post('/shown', { revision: changed.revision, index: 0 })
  const saved = (await post('/memory', { revision: changed.revision, index: 0 })).body
  assert.equal(saved.comparison.memory, demoDialogue[0])
  const erased = (await post('/memory', { revision: saved.revision, index: null })).body
  assert.equal(erased.comparison, null)
  const blank = (await post('/input', { profile: 'mom', input: '' })).body
  assert.equal(blank.memories.mom, demoDialogue[1])
  assert.equal(blank.visible, '')
  const cleared = (await post('/memory', { revision: blank.revision, index: null })).body
  assert.deepEqual(cleared.memories, {})
})

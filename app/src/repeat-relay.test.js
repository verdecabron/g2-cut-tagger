import { strict as assert } from 'node:assert'
import { randomUUID } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'
import { repeatRelay } from '../repeat-relay.js'

test('repeat relay mirrors only an acknowledged current candidate and clears on edit and disconnect', async () => {
  let handle
  repeatRelay().configureServer({ middlewares: { use(mount, handler) {
    assert.equal(mount, '/repeat-relay')
    handle = handler
  } } })

  async function stream(url) {
    const messages = []
    let close
    await handle({ method: 'GET', url, headers: {} }, {
      writeHead(status) { assert.equal(status, 200) },
      write(value) { messages.push(JSON.parse(value.slice('data: '.length))) },
      on(event, callback) { assert.equal(event, 'close'); close = callback },
    })
    return { read: () => messages.at(-1), messages, close }
  }

  async function post(url, data) {
    let status
    let body
    const encoded = Buffer.from(JSON.stringify(data))
    await handle({
      method: 'POST', url, headers: { 'content-type': 'application/json' },
      async *[Symbol.asyncIterator]() {
        for (const byte of encoded) yield Buffer.from([byte])
      },
    }, {
      writeHead(code) { status = code },
      end(value) { body = JSON.parse(value) },
    })
    return { status, body }
  }

  const laptop = await stream('/events')
  assert.deepEqual(laptop.read(), { revision: null, ready: false, shown: false })
  const simulator = await stream('/simulator')
  await handle({ method: 'GET', url: '/simulator', headers: {} }, {
    writeHead(status) { assert.equal(status, 200) },
    end(value) { assert.match(value, /^retry: 1000/) },
  })
  const { lease } = simulator.read()
  assert.deepEqual(laptop.read(), { revision: null, ready: true, shown: false })

  const revision = randomUUID()
  const attempt = { revision, lease }
  const question = '도예 수업은 어땠어?'
  assert.equal((await post('/prepare', { revision, question, alias: '가상 상대' })).status, 400)
  assert.equal((await post('/prepare', { revision, question })).status, 200)
  assert.deepEqual(laptop.read(), { revision, ready: true, shown: false })
  assert.equal((await post('/shown', attempt)).status, 409)
  assert.deepEqual(await post('/candidate', attempt), { status: 200, body: { question } })
  assert.equal(laptop.read().shown, false)
  assert.equal((await post('/shown', attempt)).status, 200)
  assert.equal(laptop.read().shown, true)
  const messages = laptop.messages.length
  assert.equal((await post('/shown', attempt)).status, 200)
  assert.equal(laptop.messages.length, messages)

  const reset = randomUUID()
  assert.equal((await post('/prepare', { revision: reset, question: '' })).status, 200)
  assert.deepEqual(laptop.read(), { revision: reset, ready: true, shown: false })
  assert.equal((await post('/candidate', attempt)).status, 409)
  assert.equal((await post('/shown', attempt)).status, 409)
  assert.deepEqual(await post('/candidate', { revision: reset, lease }), { status: 200, body: { question: '' } })
  assert.equal((await post('/shown', { revision: reset, lease })).status, 409)
  const renewed = randomUUID()
  assert.equal((await post('/prepare', { revision: renewed, question })).status, 200)
  assert.equal((await post('/candidate', { revision: renewed, lease })).status, 200)
  assert.equal((await post('/shown', { revision: renewed, lease })).status, 200)
  simulator.close()
  assert.deepEqual(laptop.read(), { revision: renewed, ready: false, shown: false })
  const reopened = await stream('/simulator')
  assert.deepEqual(laptop.read(), { revision: renewed, ready: true, shown: false })
  assert.equal((await post('/shown', { revision: renewed, lease })).status, 409)
  assert.equal((await post('/shown', reopened.read())).status, 409)
  const secondLaptop = await stream('/events')
  laptop.close()
  assert.equal(reopened.read().revision, renewed)
  secondLaptop.close()
  assert.equal(reopened.read().revision, null)
  assert.equal((await post('/candidate', reopened.read())).status, 400)
  assert.equal((await post('/prepare', { revision: randomUUID(), question })).status, 409)
  const returningLaptop = await stream('/events')
  assert.deepEqual(returningLaptop.read(), { revision: null, ready: true, shown: false })
  returningLaptop.close()
  reopened.close()
})

test('repeat entry keeps browser preview and exposes simulator status and mirror', async () => {
  const html = await readFile(new URL('../repeat.html', import.meta.url), 'utf8')
  assert.match(html, /id="tap"[^>]*>탭 미리보기/)
  assert.match(html, /id="simulator-status"[^>]*role="status"[^>]*hidden/)
  assert.match(html, /id="mirror-title"[^>]*>안경에 보낸 문장 미리보기/)
  assert.match(html, /공식 G2 시뮬레이터 · 실물 미연결/)
})

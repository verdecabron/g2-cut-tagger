import { strict as assert } from 'node:assert'
import { EventEmitter } from 'node:events'
import { mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { PassThrough, Readable } from 'node:stream'
import { test } from 'node:test'
import { repeatVoice } from '../repeat-voice.js'

test('repeat voice validates requests and removes temporary audio after returning Korean text', async t => {
  const fixture = await mkdtemp(join(tmpdir(), 'repeat-voice-test-'))
  const originalPath = process.env.PATH
  const originalModel = process.env.REPEAT_WHISPER_MODEL
  t.after(async () => {
    process.env.PATH = originalPath
    if (originalModel === undefined) delete process.env.REPEAT_WHISPER_MODEL
    else process.env.REPEAT_WHISPER_MODEL = originalModel
    await rm(fixture, { recursive: true, force: true })
  })

  let handle
  repeatVoice({ uploadTimeout: 100 }).configureServer({
    middlewares: { use(route, middleware) {
      assert.equal(route, '/repeat-voice')
      handle = middleware
    } },
  })

  async function upload(headers = {}, request = Readable.from([Buffer.from('fictional audio')])) {
    request.method = 'POST'
    request.headers = { 'content-type': 'application/octet-stream', host: '127.0.0.1', ...headers }
    const response = new EventEmitter()
    let status
    let result
    response.writeHead = code => { status = code }
    response.end = body => {
      result = JSON.parse(body)
      response.emit('finish')
    }
    await handle(request, response)
    return { status, result }
  }

  delete process.env.REPEAT_WHISPER_MODEL
  assert.equal((await upload()).status, 503)
  assert.equal((await upload({ origin: 'https://example.test' })).status, 403)
  assert.equal((await upload({ 'content-type': 'application/json' })).status, 415)
  assert.equal((await upload({ 'content-length': String(6 * 1024 * 1024) })).status, 413)
  const model = join(fixture, 'model')
  const trace = join(fixture, 'trace')
  await writeFile(model, '')
  await writeFile(join(fixture, 'ffmpeg'), `#!/bin/sh
for argument; do wave="$argument"; done
printf '%s' "$wave" > "${trace}"
printf 'fake wave' > "$wave"
`, { mode: 0o700 })
  await writeFile(join(fixture, 'whisper-cli'), `#!/bin/sh
while [ "$#" -gt 0 ]; do
  case "$1" in
    -l) [ "$2" = ko ] || exit 1 ;;
    -of) output="$2" ;;
  esac
  shift
done
printf '응, 별일 없어.\\n' > "$output.txt"
`, { mode: 0o700 })
  process.env.REPEAT_WHISPER_MODEL = model
  process.env.PATH = `${fixture}:${originalPath}`

  assert.equal((await upload({}, Readable.from([Buffer.alloc(6 * 1024 * 1024)]))).status, 413)
  const stalled = new PassThrough()
  assert.equal((await upload({}, stalled)).status, 408)
  assert.equal(stalled.destroyed, true)
  assert.deepEqual(await upload(), { status: 200, result: { transcript: '응, 별일 없어.' } })
  const wave = await readFile(trace, 'utf8')
  await assert.rejects(stat(wave), { code: 'ENOENT' })
})

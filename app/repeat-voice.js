import { spawn } from 'node:child_process'
import { mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { isAbsolute, join } from 'node:path'
const maxUpload = 5 * 1024 * 1024
const maxSeconds = 20
const sampleRate = 16000
const pcmWaveHeaderBytes = 44

function run(command, args, { signal, timeout, failureStatus }) {
  signal.throwIfAborted()
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { stdio: 'ignore' })
    let timedOut = false
    let startError
    const kill = () => child.kill('SIGKILL')
    const timer = setTimeout(() => {
      timedOut = true
      kill()
    }, timeout)
    signal.addEventListener('abort', kill, { once: true })
    child.on('error', error => { startError = error })
    child.once('close', code => {
      clearTimeout(timer)
      signal.removeEventListener('abort', kill)
      if (timedOut) reject({ status: 504 })
      else if (startError || signal.aborted) reject({ status: 503 })
      else if (code !== 0) reject({ status: failureStatus })
      else resolve()
    })
  })
}

export function repeatVoice({ uploadTimeout = 8000 } = {}) {
  let active = false

  return {
    name: 'repeat-voice',
    configureServer(server) {
      server.middlewares.use('/repeat-voice', async (request, response) => {
        const send = (status, data = {}, close = false) => {
          if (response.destroyed) return
          response.writeHead(status, {
            'Content-Type': 'application/json; charset=utf-8',
            'Cache-Control': 'no-store',
            ...(close && { Connection: 'close' }),
          })
          response.end(JSON.stringify(data))
        }

        if (request.method !== 'POST') return send(405)
        if (request.headers.origin && request.headers.origin !== `http://${request.headers.host}`) return send(403)
        if (request.headers['content-type'] !== 'application/octet-stream') return send(415)
        if (Number(request.headers['content-length']) > maxUpload) return send(413)

        const model = process.env.REPEAT_WHISPER_MODEL
        if (!model || !isAbsolute(model)) return send(503)
        if (active) return send(429)
        active = true

        const controller = new AbortController()
        response.on('close', () => controller.abort())
        let uploadExpired = false
        const timer = setTimeout(() => {
          uploadExpired = true
          response.once('finish', () => request.destroy())
          send(408, {}, true)
        }, uploadTimeout)
        const { signal } = controller
        const chunks = []
        let size = 0
        let directory

        try {
          for await (const chunk of request.iterator({ destroyOnReturn: false })) {
            size += chunk.length
            if (size > maxUpload) {
              return send(413, {}, true)
            }
            chunks.push(chunk)
          }
          clearTimeout(timer)
          if (uploadExpired) return
          if (!size) return send(400)
          if (!(await stat(model).catch(() => null))?.isFile()) return send(503)

          directory = await mkdtemp(join(tmpdir(), 'repeat-voice-'))
          const input = join(directory, 'input')
          const wave = join(directory, 'audio.wav')
          const output = join(directory, 'transcript')
          await writeFile(input, Buffer.concat(chunks, size))

          await run('ffmpeg', [
            '-nostdin', '-v', 'error', '-protocol_whitelist', 'file',
            '-format_whitelist', 'wav,mp3,aac,mov,matroska,webm,ogg,flac,aiff',
            '-threads', '2', '-i', input, '-map', '0:a:0', '-t', String(maxSeconds + 1),
            '-ac', '1', '-ar', String(sampleRate), '-map_metadata', '-1',
            '-c:a', 'pcm_s16le', '-fflags', '+bitexact', wave,
          ], { signal, timeout: 10000, failureStatus: 422 })
          const normalized = await stat(wave)
          if (normalized.size > maxSeconds * sampleRate * 2 + pcmWaveHeaderBytes) return send(413)

          await run('whisper-cli', [
            '-m', model, '-f', wave, '-l', 'ko', '-t', '2', '-otxt', '-of', output, '-np',
          ], { signal, timeout: 60000, failureStatus: 503 })
          const transcript = (await readFile(`${output}.txt`, 'utf8')).trim().replace(/\s+/g, ' ').slice(0, 280)
          if (!/[가-힣]/u.test(transcript)) return send(422)
          send(200, { transcript })
        } catch (error) {
          if (!uploadExpired) send(error.status || 503)
        } finally {
          clearTimeout(timer)
          if (directory) {
            await rm(directory, { recursive: true, force: true, maxRetries: 2 }).catch(() => {
              server.config.logger.warn('임시 음성 파일 정리에 실패했습니다.')
            })
          }
          active = false
        }
      })
    },
  }
}

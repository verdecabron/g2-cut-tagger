import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'
import { repeatRelay } from './repeat-relay.js'
import { repeatVoice } from './repeat-voice.js'
import { demoDialogue } from './src/demo.js'
import { generateQuestions, isDemoProfile } from './src/question.js'

function rehearsalSession() {
  let state = {
    revision: 0,
    profile: '',
    profiles: { mom: '엄마', dad: '친구' },
    memories: {},
    input: '',
    visible: '',
    index: null,
    count: 0,
    phase: 'idle',
    comparison: null,
  }
  let attempt
  const listeners = new Set()

  function broadcast() {
    const message = `data: ${JSON.stringify(state)}\n\n`
    for (const listener of listeners) listener.write(message)
  }

  function revise(update) {
    attempt?.controller.abort()
    attempt = undefined
    state = {
      ...state, ...update, revision: state.revision + 1,
      visible: '', index: null, count: 0, phase: 'idle', error: undefined,
    }
    broadcast()
    return state
  }

  return {
    name: 'rehearsal-session',
    configureServer(server) {
      server.middlewares.use('/rehearsal', async (request, response) => {
        const send = (status, data) => {
          response.writeHead(status, {
            'Content-Type': 'application/json; charset=utf-8',
            'Cache-Control': 'no-store',
          })
          response.end(JSON.stringify(data))
        }

        if (request.method === 'GET' && request.url === '/events') {
          response.writeHead(200, {
            'Content-Type': 'text/event-stream; charset=utf-8',
            'Cache-Control': 'no-store',
          })
          response.write(`data: ${JSON.stringify(state)}\n\n`)
          listeners.add(response)
          response.on('close', () => listeners.delete(response))
          return
        }

        if (request.method !== 'POST' || !['/input', '/memory', '/profile', '/candidate', '/shown'].includes(request.url)) {
          send(404, {})
          return
        }

        if (request.headers['content-type'] !== 'application/json') {
          send(415, {})
          return
        }

        try {
          const chunks = []
          let bytes = 0
          for await (const chunk of request) {
            bytes += chunk.length
            if (bytes <= 4096) chunks.push(chunk)
          }
          if (bytes > 4096) {
            send(413, {})
            return
          }

          const data = JSON.parse(Buffer.concat(chunks).toString('utf8'))
          if (request.url === '/input') {
            if (typeof data?.input !== 'string' || (data.profile !== '' && !isDemoProfile(data.profile))) {
              send(400, {})
              return
            }
            const { profile } = data
            const input = data.input.slice(0, 280)
            const comparison = profile === state.profile && input === state.input ? state.comparison : null
            send(200, revise({ profile, input, comparison }))
            return
          }

          if (!Number.isInteger(data?.revision)) {
            send(400, {})
            return
          }
          if (data.revision !== state.revision) {
            send(409, {})
            return
          }

          if (request.url === '/memory') {
            if (!state.profile || (data.index !== null && !Number.isInteger(data.index))
              || (data.index !== null && !demoDialogue[data.index])) {
              send(400, {})
              return
            }
            const memories = { ...state.memories }
            if (data.index === null) delete memories[state.profile]
            else memories[state.profile] = demoDialogue[data.index]
            const comparison = state.comparison && data.index !== null
              ? { ...state.comparison, memory: memories[state.profile], after: '' }
              : null
            send(200, revise({ memories, comparison }))
            return
          }

          if (request.url === '/profile') {
            const label = typeof data.label === 'string' ? data.label.trim() : ''
            if (!state.profile || !label || label.length > 24 || /[\p{C}\p{Zl}\p{Zp}]/u.test(label)) {
              send(400, {})
              return
            }
            send(200, revise({ profiles: { ...state.profiles, [state.profile]: label } }))
            return
          }

          if (request.url === '/candidate') {
            const { revision, profile, input } = state
            if (!profile || !input.trim()) {
              send(200, { revision, questions: [] })
              return
            }
            if (!attempt) {
              const controller = new AbortController()
              const result = generateQuestions(input, state.memories[profile], { signal: controller.signal })
              attempt = { controller, result }
              state.phase = 'generating'
              broadcast()
            }

            const result = await attempt.result
            if (revision !== state.revision) {
              send(409, {})
              return
            }

            if (state.phase === 'generating') {
              state.phase = result.error ? 'error' : result.questions.length ? 'ready' : 'empty'
              if (result.error) state.error = result.error
              broadcast()
            }
            send(200, { revision, ...result })
            return
          }

          if (request.url === '/shown' && attempt && (data.index === 0 || data.index === 1)) {
            const { revision } = state
            const { questions } = await attempt.result
            const question = questions?.[data.index]
            if (!question || revision !== state.revision) {
              send(409, {})
              return
            }
            state.count = questions.length
            state.visible = question
            state.index = data.index
            state.phase = 'shown'
            if (data.index === 0) {
              const { profile, input, comparison } = state
              const memory = state.memories[profile]
              if (!memory && !comparison) {
                state.comparison = { profile, input, before: question, memory: '', after: '' }
              } else if (comparison && memory && memory === comparison.memory && !comparison.after) {
                state.comparison = { ...comparison, after: question }
              }
            }
            broadcast()
            send(200, {})
            return
          }

          send(400, {})
        } catch {
          send(400, {})
        }
      })
    },
  }
}

export default defineConfig({
  base: './',
  build: {
    rollupOptions: {
      input: {
        main: fileURLToPath(new URL('./index.html', import.meta.url)),
        repeat: fileURLToPath(new URL('./repeat.html', import.meta.url)),
      },
    },
  },
  server: { host: '127.0.0.1' },
  plugins: [rehearsalSession(), repeatRelay(), repeatVoice()],
})

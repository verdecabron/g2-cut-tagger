import { randomUUID } from 'node:crypto'
import { validQuestion } from './src/repeat-state.js'

const isRevision = value => typeof value === 'string'
  && /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(value)

export function repeatRelay() {
  let revision = null
  let question = ''
  let shown = false
  let fetched = false
  let simulator = null
  const laptops = new Set()

  function broadcast() {
    const state = { revision, shown, ready: Boolean(simulator) }
    for (const laptop of laptops) laptop.write(`data: ${JSON.stringify(state)}\n\n`)
    simulator?.response.write(`data: ${JSON.stringify({ revision, lease: simulator.lease })}\n\n`)
  }

  return {
    name: 'repeat-relay',
    configureServer(server) {
      server.middlewares.use('/repeat-relay', async (request, response) => {
        const send = (status, body = {}) => {
          response.writeHead(status, {
            'Content-Type': 'application/json; charset=utf-8',
            'Cache-Control': 'no-store',
          })
          response.end(JSON.stringify(body))
        }

        if (request.headers.origin && request.headers.origin !== `http://${request.headers.host}`) {
          send(403)
          return
        }

        if (request.method === 'GET' && ['/events', '/simulator'].includes(request.url)) {
          response.writeHead(200, {
            'Content-Type': 'text/event-stream; charset=utf-8',
            'Cache-Control': 'no-store',
          })
          if (request.url === '/simulator') {
            if (simulator) {
              response.end('retry: 1000\n\n')
              return
            }
            simulator = { response, lease: randomUUID() }
            shown = false
            fetched = false
          } else {
            laptops.add(response)
          }
          response.on('close', () => {
            if (simulator?.response === response) {
              shown = false
              fetched = false
              simulator = null
              broadcast()
            }
            if (laptops.delete(response) && laptops.size === 0) {
              revision = null
              question = ''
              shown = false
              fetched = false
              broadcast()
            }
          })
          broadcast()
          return
        }

        if (request.method !== 'POST' || !['/prepare', '/candidate', '/shown'].includes(request.url)) {
          send(404)
          return
        }
        if (request.headers['content-type'] !== 'application/json') {
          send(415)
          return
        }

        try {
          const chunks = []
          let bytes = 0
          for await (const chunk of request) {
            bytes += chunk.length
            if (bytes > 1024) {
              send(413)
              return
            }
            chunks.push(chunk)
          }
          const data = JSON.parse(Buffer.concat(chunks).toString('utf8'))
          if (!isRevision(data?.revision)) {
            send(400)
            return
          }
          if (request.url === '/prepare') {
            if (!laptops.size) {
              send(409)
              return
            }
            if (Object.keys(data).length !== 2 || (data.question !== '' && !validQuestion(data.question))) {
              send(400)
              return
            }
            revision = data.revision
            question = data.question
            shown = false
            fetched = false
            broadcast()
            send(200)
            return
          }

          if (data.revision !== revision || !simulator || data.lease !== simulator.lease) {
            send(409)
            return
          }
          if (request.url === '/candidate') {
            fetched = true
            send(200, { question })
            return
          }
          if (!question || !fetched) {
            send(409)
            return
          }
          if (!shown) {
            shown = true
            broadcast()
          }
          send(200)
        } catch {
          send(400)
        }
      })
    },
  }
}

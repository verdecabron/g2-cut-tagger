import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createServer } from '../../app/node_modules/vite/dist/node/index.js'
import { repeatRelay } from '../../app/repeat-relay.js'
import { loadLiveScene, loadReplay } from './replay.mjs'

const windows = loadReplay()
const server = await createServer({
  configFile: false,
  root: fileURLToPath(new URL('.', import.meta.url)),
  cacheDir: join(tmpdir(), 'muddukdduk-director-vite'),
  server: {
    host: '127.0.0.1',
    port: 5211,
    strictPort: true,
    fs: { allow: ['.', '../../app'].map(path => fileURLToPath(new URL(path, import.meta.url))), deny: [
      '**/.env*', '**/*.{crt,pem}', '**/.git/**', '**/docs/research/samples/**',
    ] },
  },
  plugins: [repeatRelay(), {
    name: 'director-window',
    configureServer(server) {
      server.middlewares.use('/director-live', (request, response) => {
        const params = new URL(request.url, 'http://127.0.0.1').searchParams
        const finishedAt = params.has('end') ? Number(params.get('end')) : undefined
        const scene = request.method === 'GET' ? loadLiveScene(params.get('scene'), finishedAt) : null
        response.writeHead(request.method !== 'GET' ? 405 : scene ? 200 : 404, {
          'Content-Type': 'application/json; charset=utf-8',
          'Cache-Control': 'no-store',
        })
        response.end(JSON.stringify(scene || {}))
      })
      server.middlewares.use('/director-window', (request, response) => {
        const url = new URL(request.url, 'http://127.0.0.1')
        const raw = url.searchParams.get('index')
        const index = raw !== null && /^\d+$/.test(raw) ? Number(raw) : -1
        const result = windows[index]
        response.writeHead(request.method !== 'GET' ? 405 : result ? 200 : 404, {
          'Content-Type': 'application/json; charset=utf-8',
          'Cache-Control': 'no-store',
        })
        response.end(JSON.stringify(request.method === 'GET' && result ? {
          ...result, count: windows.length,
        } : {}))
      })
    },
  }],
})
await server.listen()
server.printUrls()

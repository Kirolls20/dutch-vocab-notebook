// Server for the hosted Dutch notebook app.
// Serves the built app from dist/ and the API under /api/.
// Uses only Node built-ins. Needs Node 22.13 or newer (for node:sqlite).
//
//   npm run build
//   node server.mjs
//
// Environment variables:
//   PORT        Port to listen on. Default 3000.
//   HOST        Address to listen on. Default 0.0.0.0.
//   DATA_DIR    Folder for notebooks.db. Default ./data. Mount a disk here.
//   DIST_DIR    Folder with the built app. Default ./dist.
//   TLS_CERT    Path of a certificate file, for direct HTTPS. Optional.
//   TLS_KEY     Path of the private key for TLS_CERT. Optional.
//   AZURE_SPEECH_KEY, AZURE_SPEECH_REGION, AZURE_SPEECH_VOICE  Optional online voice.

import { createServer } from 'node:http'
import { createServer as createHttpsServer } from 'node:https'
import { createReadStream, existsSync } from 'node:fs'
import { readFile, stat } from 'node:fs/promises'
import { extname, join, resolve, sep } from 'node:path'
import { createSyncHandler } from './server/sync-api.mjs'
import { createTtsHandler } from './server/tts-api.mjs'
import { createLookupHandler } from './server/lookup-api.mjs'

const port = Number(process.env.PORT || 3000)
const host = process.env.HOST || '0.0.0.0'
const distDir = resolve(process.env.DIST_DIR || 'dist')
const dataDir = resolve(process.env.DATA_DIR || 'data')
const certFile = process.env.TLS_CERT || ''
const keyFile = process.env.TLS_KEY || ''

const sync = createSyncHandler({ dbFile: join(dataDir, 'notebooks.db') })
const tts = createTtsHandler({
  key: process.env.AZURE_SPEECH_KEY ?? '',
  region: process.env.AZURE_SPEECH_REGION ?? '',
  voice: process.env.AZURE_SPEECH_VOICE || 'nl-NL-FennaNeural',
})
const lookup = createLookupHandler()

/** Run the API handlers one after the other. Sync goes last: it answers unknown /api/ paths. */
function api(req, res, next) {
  lookup(req, res, (error) => {
    if (error) {
      next(error)
      return
    }
    tts(req, res, (error2) => {
      if (error2) {
        next(error2)
        return
      }
      sync(req, res, next)
    })
  })
}

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
  '.woff2': 'font/woff2',
}

function plain(res, status, text) {
  res.statusCode = status
  res.setHeader('Content-Type', 'text/plain; charset=utf-8')
  res.end(text)
}

async function serveFile(req, res, file, cacheControl) {
  const info = await stat(file)
  if (!info.isFile()) return false
  res.statusCode = 200
  res.setHeader('Content-Type', TYPES[extname(file).toLowerCase()] ?? 'application/octet-stream')
  res.setHeader('Content-Length', info.size)
  res.setHeader('Cache-Control', cacheControl)
  if (req.method === 'HEAD') {
    res.end()
    return true
  }
  await new Promise((resolveStream) => {
    const stream = createReadStream(file)
    stream.on('error', () => {
      if (!res.headersSent) plain(res, 500, 'Server error')
      else res.end()
      resolveStream()
    })
    res.on('finish', resolveStream)
    res.on('close', resolveStream)
    stream.pipe(res)
  })
  return true
}

async function serveStatic(req, res, url) {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.setHeader('Allow', 'GET, HEAD')
    plain(res, 405, 'Method Not Allowed')
    return
  }

  let pathname
  try {
    pathname = decodeURIComponent(url.pathname)
  } catch {
    plain(res, 400, 'Bad Request')
    return
  }

  const target = resolve(distDir, '.' + (pathname === '/' ? '/index.html' : pathname))
  // Never serve files outside dist/.
  if (target !== distDir && !target.startsWith(distDir + sep)) {
    plain(res, 404, 'Not Found')
    return
  }

  try {
    // Built files have a hash in the name, so the browser can keep them for a long time.
    const cache = pathname.startsWith('/assets/')
      ? 'public, max-age=31536000, immutable'
      : 'no-cache'
    if (await serveFile(req, res, target, cache)) return
  } catch {
    // File is not there. Check the single-page app below.
  }

  // A page path with no file extension goes to index.html (single-page app).
  const lastPart = pathname.split('/').pop() ?? ''
  if (!lastPart.includes('.')) {
    try {
      if (await serveFile(req, res, join(distDir, 'index.html'), 'no-cache')) return
    } catch {
      // The app is not built yet.
    }
  }
  plain(res, 404, 'Not Found')
}

function requestHandler(req, res) {
  const url = new URL(req.url ?? '/', 'http://localhost')
  res.setHeader('X-Content-Type-Options', 'nosniff')
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin')

  if (url.pathname === '/healthz') {
    plain(res, 200, 'ok')
    return
  }

  if (url.pathname.startsWith('/api/')) {
    api(req, res, (error) => {
      if (res.headersSent) {
        res.end()
        return
      }
      res.statusCode = error ? 500 : 404
      res.setHeader('Content-Type', 'application/json; charset=utf-8')
      res.end(JSON.stringify({ error: error ? 'The server failed.' : 'Not found.' }))
    })
    return
  }

  serveStatic(req, res, url).catch(() => {
    if (!res.headersSent) plain(res, 500, 'Server error')
    else res.end()
  })
}

if (!existsSync(join(distDir, 'index.html'))) {
  console.warn(`No ${join(distDir, 'index.html')} found. Run "npm run build" first.`)
}

let server
if (certFile && keyFile) {
  let cert, key
  try {
    ;[cert, key] = await Promise.all([readFile(certFile), readFile(keyFile)])
  } catch (error) {
    console.error(`Cannot read TLS_CERT or TLS_KEY: ${error instanceof Error ? error.message : error}`)
    process.exit(1)
  }
  server = createHttpsServer({ cert, key }, requestHandler)
} else {
  server = createServer(requestHandler)
}

server.listen(port, host, () => {
  const scheme = certFile && keyFile ? 'https' : 'http'
  console.log(`Dutch notebook app on ${scheme}://${host}:${port}`)
  console.log(`App files: ${distDir}`)
  console.log(`Database: ${join(dataDir, 'notebooks.db')}`)
})

const stop = () => {
  server.close(() => process.exit(0))
  setTimeout(() => process.exit(0), 5000).unref()
}
process.on('SIGTERM', stop)
process.on('SIGINT', stop)

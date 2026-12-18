import { request } from 'node:https'

const MAX_CHARS = 400
const CACHE_LIMIT = 400
const cache = new Map()

const escapeXml = (value) =>
  value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')

/** Build the SSML text for Azure Speech. */
export function buildSsml(text, rate, voice) {
  const percent = Math.round((Math.min(1.5, Math.max(0.5, rate)) - 1) * 100)
  const prosodyRate = `${percent >= 0 ? '+' : ''}${percent}%`
  return (
    "<speak version='1.0' xmlns='http://www.w3.org/2001/10/synthesis' xml:lang='nl-NL'>" +
    `<voice name='${escapeXml(voice)}'><prosody rate='${prosodyRate}'>` +
    `${escapeXml(text)}</prosody></voice></speak>`
  )
}

/** Uses the official Azure Speech text-to-speech REST API. */
function synthesize(text, rate, options) {
  const ssml = buildSsml(text, rate, options.voice)
  const url = `https://${options.region}.tts.speech.microsoft.com/cognitiveservices/v1`

  return new Promise((resolve, reject) => {
    const req = request(
      url,
      {
        method: 'POST',
        headers: {
          'Ocp-Apim-Subscription-Key': options.key,
          'Content-Type': 'application/ssml+xml',
          'X-Microsoft-OutputFormat': 'audio-24khz-48kbitrate-mono-mp3',
          'User-Agent': 'dutch-vocab-notebook',
          'Content-Length': Buffer.byteLength(ssml),
        },
      },
      (res) => {
        const chunks = []
        res.on('data', (chunk) => chunks.push(chunk))
        res.on('end', () =>
          resolve({
            status: res.statusCode ?? 502,
            contentType: String(res.headers['content-type'] ?? ''),
            body: Buffer.concat(chunks),
          }),
        )
      },
    )
    req.on('error', reject)
    req.setTimeout(15_000, () => req.destroy(new Error('TTS request timed out')))
    req.write(ssml)
    req.end()
  })
}

function remember(key, audio) {
  if (cache.size >= CACHE_LIMIT) {
    const oldest = cache.keys().next().value
    if (oldest) cache.delete(oldest)
  }
  cache.set(key, audio)
}

const isConfigured = (options) => Boolean(options.key && options.region)

/**
 * Serves Dutch audio at /api/tts?text=...&rate=0.9 and status at /api/tts/status.
 * The browser uses it only when it has no Dutch system voice.
 *
 * @param {{ key: string, region: string, voice: string }} options
 */
export function createTtsHandler(options) {
  return (req, res, next) => {
    const url = new URL(req.url ?? '/', 'http://localhost')

    if (url.pathname === '/api/tts/status') {
      res.statusCode = 200
      res.setHeader('Content-Type', 'application/json; charset=utf-8')
      res.end(
        JSON.stringify({
          configured: isConfigured(options),
          voice: isConfigured(options) ? options.voice : null,
        }),
      )
      return
    }

    if (url.pathname !== '/api/tts') {
      next?.()
      return
    }

    if (!isConfigured(options)) {
      res.statusCode = 503
      res.setHeader('Content-Type', 'application/json; charset=utf-8')
      res.end(JSON.stringify({ error: 'Online voice is not set up.' }))
      return
    }

    const text = (url.searchParams.get('text') ?? '').replace(/\s+/g, ' ').trim().slice(0, MAX_CHARS)
    if (!text) {
      res.statusCode = 400
      res.setHeader('Content-Type', 'application/json; charset=utf-8')
      res.end(JSON.stringify({ error: 'Missing text' }))
      return
    }

    const rate = Number(url.searchParams.get('rate') ?? '0.9')
    const safeRate = Number.isFinite(rate) ? Math.min(1.5, Math.max(0.5, rate)) : 0.9
    const cacheKey = `${options.voice}|${safeRate}|${text}`
    const cached = cache.get(cacheKey)
    if (cached) {
      res.statusCode = 200
      res.setHeader('Content-Type', 'audio/mpeg')
      res.setHeader('Cache-Control', 'public, max-age=86400')
      res.end(cached)
      return
    }

    synthesize(text, safeRate, options)
      .then((result) => {
        if (result.status !== 200 || !result.contentType.startsWith('audio/')) {
          res.statusCode = 502
          res.setHeader('Content-Type', 'application/json; charset=utf-8')
          res.end(JSON.stringify({ error: 'The online voice did not return audio.' }))
          return
        }
        remember(cacheKey, result.body)
        res.statusCode = 200
        res.setHeader('Content-Type', result.contentType)
        res.setHeader('Cache-Control', 'public, max-age=86400')
        res.end(result.body)
      })
      .catch(() => {
        res.statusCode = 502
        res.setHeader('Content-Type', 'application/json; charset=utf-8')
        res.end(JSON.stringify({ error: 'The online voice is not reachable.' }))
      })
  }
}

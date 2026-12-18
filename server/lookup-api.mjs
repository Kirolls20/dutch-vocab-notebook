import { request } from 'node:https'

const MAX_WORD_LENGTH = 60
const MAX_RESPONSE_BYTES = 1_500_000
const CACHE_LIMIT = 300
const MAX_EXAMPLES = 3
const TIMEOUT_MS = 10_000

const cache = new Map()

function getJson(url) {
  return new Promise((resolve, reject) => {
    const req = request(
      url,
      {
        headers: {
          Accept: 'application/json',
          'User-Agent': 'dutch-vocab-notebook',
        },
      },
      (res) => {
        if ((res.statusCode ?? 500) !== 200) {
          res.resume()
          reject(new Error(`Look-up failed with status ${res.statusCode}`))
          return
        }
        const chunks = []
        let size = 0
        res.on('data', (chunk) => {
          size += chunk.length
          if (size > MAX_RESPONSE_BYTES) {
            req.destroy(new Error('Look-up response is too large'))
            return
          }
          chunks.push(chunk)
        })
        res.on('end', () => {
          try {
            resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')))
          } catch (error) {
            reject(error)
          }
        })
      },
    )
    req.on('error', reject)
    req.setTimeout(TIMEOUT_MS, () => req.destroy(new Error('Look-up timed out')))
    req.end()
  })
}

function decodeEntities(value) {
  return value
    .replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number(code)))
    .replace(/&#x([0-9a-f]+);/gi, (_, code) => String.fromCodePoint(parseInt(code, 16)))
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim()
}

const escapeRegExp = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** True when the sentence contains the word, allowing simple inflections. */
function sentenceHasWord(sentence, word) {
  const base = word.trim().toLowerCase()
  const stems = new Set([base])
  for (const suffix of ['en', 'e', 's', 'de', 'te']) {
    if (base.endsWith(suffix) && base.length - suffix.length >= 3) {
      stems.add(base.slice(0, -suffix.length))
    }
  }
  for (const stem of stems) {
    if (stem.length < 3) continue
    let pattern = escapeRegExp(stem)
    pattern = pattern.replace(/([aeiou])([bcdfghjklmnpqrstvwxz])$/, '$1{1,2}$2')
    pattern = pattern.replace(/([bcdfghjklmnpqrstvwxz])$/, '$1{1,2}')
    if (new RegExp(`\\b${pattern}(?:e|en|s|de|te|n|t)?\\b`, 'i').test(sentence)) return true
  }
  return false
}

function normaliseWord(raw) {
  const word = raw.replace(/\s+/g, ' ').trim()
  if (!word || word.length > MAX_WORD_LENGTH) return null
  if (!/^[\p{L}\p{M}\s'’.?!,;:-]+$/u.test(word)) return null
  return word
}

async function translate(word) {
  const url =
    'https://api.mymemory.translated.net/get?q=' +
    encodeURIComponent(word) +
    '&langpair=nl%7Cen'
  const data = await getJson(url)
  if (data.quotaFinished) throw new Error('The free translation limit is reached for today.')
  if (Number(data.responseStatus) !== 200) throw new Error('Translation is not available right now.')
  const text = decodeEntities(data.responseData?.translatedText ?? '')
  if (!text) throw new Error('No translation found.')
  return text
}

async function findExamples(word) {
  const url =
    'https://tatoeba.org/en/api_v0/search?from=dut&to=eng&orphans=no&unapproved=no&sort=relevance&query=' +
    encodeURIComponent(word)
  const data = await getJson(url)
  const results = Array.isArray(data.results) ? data.results : []

  const examples = []
  const seen = new Set()
  for (const result of results) {
    const dutch = decodeEntities(result.text ?? '')
    if (!dutch || dutch.length > 160 || seen.has(dutch.toLowerCase())) continue
    if (!sentenceHasWord(dutch, word)) continue
    const english = (result.translations ?? [])
      .flat()
      .find((translation) => translation.lang === 'eng' && translation.text)?.text
    if (!english) continue
    seen.add(dutch.toLowerCase())
    examples.push({ dutch, english: decodeEntities(english) })
    if (examples.length >= MAX_EXAMPLES) break
  }
  return examples
}

function remember(word, result) {
  if (cache.size >= CACHE_LIMIT) {
    const oldest = cache.keys().next().value
    if (oldest) cache.delete(oldest)
  }
  cache.set(word, result)
}

/**
 * Free word look-up at /api/lookup?word=...
 * Translation comes from MyMemory, examples come from Tatoeba.
 * No API key is needed.
 */
export function createLookupHandler() {
  return (req, res, next) => {
    const url = new URL(req.url ?? '/', 'http://localhost')
    if (url.pathname !== '/api/lookup') {
      next?.()
      return
    }

    const word = normaliseWord(url.searchParams.get('word') ?? '')
    if (!word) {
      res.statusCode = 400
      res.setHeader('Content-Type', 'application/json; charset=utf-8')
      res.end(JSON.stringify({ error: 'Enter a Dutch word or short phrase.' }))
      return
    }

    const cacheKey = word.toLowerCase()
    const cached = cache.get(cacheKey)
    if (cached) {
      res.statusCode = 200
      res.setHeader('Content-Type', 'application/json; charset=utf-8')
      res.setHeader('Cache-Control', 'public, max-age=3600')
      res.end(JSON.stringify(cached))
      return
    }

    Promise.allSettled([translate(word), findExamples(word)])
      .then(([translationResult, examplesResult]) => {
        if (translationResult.status === 'rejected') {
          res.statusCode = 502
          res.setHeader('Content-Type', 'application/json; charset=utf-8')
          res.end(
            JSON.stringify({
              error:
                translationResult.reason instanceof Error
                  ? translationResult.reason.message
                  : 'Look-up is not available right now.',
            }),
          )
          return
        }

        const result = {
          word,
          translation: translationResult.value,
          examples: examplesResult.status === 'fulfilled' ? examplesResult.value : [],
        }
        remember(cacheKey, result)
        res.statusCode = 200
        res.setHeader('Content-Type', 'application/json; charset=utf-8')
        res.setHeader('Cache-Control', 'public, max-age=3600')
        res.end(JSON.stringify(result))
      })
      .catch(() => {
        res.statusCode = 502
        res.setHeader('Content-Type', 'application/json; charset=utf-8')
        res.end(JSON.stringify({ error: 'Look-up is not available right now.' }))
      })
  }
}

import { mkdirSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { randomBytes, randomUUID, scryptSync, timingSafeEqual } from 'node:crypto'
import { DatabaseSync } from 'node:sqlite'

const MAX_BODY_BYTES = 2_000_000
const CODE_ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789'
const USERNAME_PATTERN = /^[a-zA-Z0-9_.-]{3,24}$/

function sendJson(res, status, body) {
  res.statusCode = status
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  res.end(JSON.stringify(body))
}

function readBody(req) {
  return new Promise((resolveBody, reject) => {
    const chunks = []
    let size = 0
    req.on('data', (chunk) => {
      size += chunk.length
      if (size > MAX_BODY_BYTES) {
        reject(new Error('The notebook is too large.'))
        req.destroy()
        return
      }
      chunks.push(chunk)
    })
    req.on('end', () => resolveBody(Buffer.concat(chunks).toString('utf8')))
    req.on('error', reject)
  })
}

function makeShareCode() {
  const bytes = randomBytes(12)
  return Array.from(bytes, (byte) => CODE_ALPHABET[byte % CODE_ALPHABET.length]).join('')
}

function hashPassword(password, salt) {
  return scryptSync(password, salt, 64).toString('hex')
}

function normaliseShareCode(raw) {
  return raw.toLowerCase().replace(/[^a-z0-9]/g, '')
}

/**
 * Accounts and sync with a SQLite file: data/notebooks.db
 *
 * Each user logs in with a username and a password. The password is stored as a
 * salted scrypt hash. A login gives a session token. The token lets the user
 * read and write their own notebook only.
 *
 * Each user also has a share code. Anyone with the share code can READ the
 * notebook, but cannot change it.
 *
 * @param {{ dbFile?: string }} [options]
 */
export function createSyncHandler(options = {}) {
  const file = options.dbFile ?? resolve(process.cwd(), 'data', 'notebooks.db')
  let db = null

  const open = () => {
    if (db) return db
    mkdirSync(dirname(file), { recursive: true })
    db = new DatabaseSync(file)
    db.exec(`
      CREATE TABLE IF NOT EXISTS users (
        id TEXT PRIMARY KEY,
        username TEXT NOT NULL COLLATE NOCASE UNIQUE,
        salt TEXT NOT NULL,
        password_hash TEXT NOT NULL,
        share_code TEXT NOT NULL UNIQUE,
        created_at INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS sessions (
        token TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        created_at INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS notebooks (
        user_id TEXT PRIMARY KEY,
        data TEXT NOT NULL,
        updated_at INTEGER NOT NULL
      );
    `)
    return db
  }

  const handler = (req, res, next) => {
    const url = new URL(req.url ?? '/', 'http://localhost')
    if (!url.pathname.startsWith('/api/')) {
      next?.()
      return
    }
    handle(req, res, url).catch((error) => {
      sendJson(res, 500, {
        error: error instanceof Error ? error.message : 'The server failed.',
      })
    })
  }

  async function handle(req, res, url) {
    const store = open()
    const path = url.pathname
    const method = req.method ?? 'GET'

    const token = (() => {
      const header = req.headers.authorization ?? ''
      return header.startsWith('Bearer ') ? header.slice(7).trim() : ''
    })()

    const authUser = () => {
      if (!token) return null
      const row = store
        .prepare(
          `SELECT u.id, u.username, u.salt, u.password_hash, u.share_code
           FROM sessions s JOIN users u ON u.id = s.user_id
           WHERE s.token = ?`,
        )
        .get(token)
      return row ?? null
    }

    /** The logged-in user, or null after sending the 401 answer. */
    const requireUser = () => {
      const user = authUser()
      if (!user) sendJson(res, 401, { error: 'Please log in again.' })
      return user
    }

    const startSession = (userId) => {
      const newToken = randomBytes(32).toString('hex')
      store
        .prepare('INSERT INTO sessions (token, user_id, created_at) VALUES (?, ?, ?)')
        .run(newToken, userId, Date.now())
      return newToken
    }

    const readJson = async () => {
      const raw = await readBody(req)
      try {
        const parsed = JSON.parse(raw || '{}')
        return parsed && typeof parsed === 'object' ? parsed : {}
      } catch {
        return {}
      }
    }

    if (path === '/api/auth/register' && method === 'POST') {
      const body = await readJson()
      const username = typeof body.username === 'string' ? body.username.trim() : ''
      const password = typeof body.password === 'string' ? body.password : ''
      if (!USERNAME_PATTERN.test(username)) {
        sendJson(res, 400, { error: 'Use a username with 3 to 24 letters or numbers.' })
        return
      }
      if (password.length < 6) {
        sendJson(res, 400, { error: 'Use a password with at least 6 characters.' })
        return
      }
      const taken = store.prepare('SELECT id FROM users WHERE username = ?').get(username)
      if (taken) {
        sendJson(res, 409, { error: 'This username is taken. Try another one.' })
        return
      }
      const id = randomUUID()
      const salt = randomBytes(16).toString('hex')
      const shareCode = makeShareCode()
      store
        .prepare(
          `INSERT INTO users (id, username, salt, password_hash, share_code, created_at)
           VALUES (?, ?, ?, ?, ?, ?)`,
        )
        .run(id, username, salt, hashPassword(password, salt), shareCode, Date.now())
      sendJson(res, 200, { token: startSession(id), username, shareCode })
      return
    }

    if (path === '/api/auth/login' && method === 'POST') {
      const body = await readJson()
      const username = typeof body.username === 'string' ? body.username.trim() : ''
      const password = typeof body.password === 'string' ? body.password : ''
      const user = store
        .prepare(
          'SELECT id, username, salt, password_hash, share_code FROM users WHERE username = ?',
        )
        .get(username)
      if (!user) {
        sendJson(res, 401, { error: 'Wrong username or password.' })
        return
      }
      const expected = Buffer.from(user.password_hash, 'hex')
      const actual = Buffer.from(hashPassword(password, user.salt), 'hex')
      if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) {
        sendJson(res, 401, { error: 'Wrong username or password.' })
        return
      }
      sendJson(res, 200, {
        token: startSession(user.id),
        username: user.username,
        shareCode: user.share_code,
      })
      return
    }

    if (path === '/api/auth/logout' && method === 'POST') {
      if (token) store.prepare('DELETE FROM sessions WHERE token = ?').run(token)
      sendJson(res, 200, { ok: true })
      return
    }

    if (path === '/api/auth/password' && method === 'POST') {
      const user = requireUser()
      if (!user) return
      const body = await readJson()
      const current = typeof body.currentPassword === 'string' ? body.currentPassword : ''
      const next = typeof body.newPassword === 'string' ? body.newPassword : ''
      const expected = Buffer.from(user.password_hash, 'hex')
      const actual = Buffer.from(hashPassword(current, user.salt), 'hex')
      if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) {
        sendJson(res, 400, { error: 'The current password is wrong.' })
        return
      }
      if (next.length < 6) {
        sendJson(res, 400, { error: 'Use a new password with at least 6 characters.' })
        return
      }
      const salt = randomBytes(16).toString('hex')
      store
        .prepare('UPDATE users SET salt = ?, password_hash = ? WHERE id = ?')
        .run(salt, hashPassword(next, salt), user.id)
      // Sign out the other devices. Keep this session.
      store.prepare('DELETE FROM sessions WHERE user_id = ? AND token <> ?').run(user.id, token)
      sendJson(res, 200, { ok: true })
      return
    }

    if (path === '/api/me' && method === 'GET') {
      const user = requireUser()
      if (!user) return
      sendJson(res, 200, { username: user.username, shareCode: user.share_code })
      return
    }

    if (path === '/api/share/new' && method === 'POST') {
      const user = requireUser()
      if (!user) return
      const shareCode = makeShareCode()
      store.prepare('UPDATE users SET share_code = ? WHERE id = ?').run(shareCode, user.id)
      sendJson(res, 200, { shareCode })
      return
    }

    if (path === '/api/notebook' && method === 'GET') {
      const user = requireUser()
      if (!user) return
      const row = store.prepare('SELECT data FROM notebooks WHERE user_id = ?').get(user.id)
      sendJson(res, 200, { notebook: row?.data ?? null })
      return
    }

    if (path === '/api/notebook' && method === 'PUT') {
      const user = requireUser()
      if (!user) return
      const body = await readBody(req)
      try {
        JSON.parse(body)
      } catch {
        sendJson(res, 400, { error: 'The notebook is not valid JSON.' })
        return
      }
      store
        .prepare(
          `INSERT INTO notebooks (user_id, data, updated_at) VALUES (?, ?, ?)
           ON CONFLICT(user_id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at`,
        )
        .run(user.id, body, Date.now())
      sendJson(res, 200, { ok: true })
      return
    }

    if (path === '/api/share' && method === 'GET') {
      const code = normaliseShareCode(url.searchParams.get('code') ?? '')
      if (code.length !== 12) {
        sendJson(res, 400, { error: 'The share code is not valid.' })
        return
      }
      const user = store
        .prepare('SELECT id, username FROM users WHERE share_code = ?')
        .get(code)
      if (!user) {
        sendJson(res, 404, { error: 'No notebook with this code.' })
        return
      }
      const row = store.prepare('SELECT data FROM notebooks WHERE user_id = ?').get(user.id)
      sendJson(res, 200, { owner: user.username, notebook: row?.data ?? null })
      return
    }

    sendJson(res, 404, { error: 'Not found.' })
  }

  return handler
}

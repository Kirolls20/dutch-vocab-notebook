/** Where this browser keeps the login token of the current user. */
export const TOKEN_KEY = 'nl-vocab:token'
/** Where this browser keeps who is logged in, so the notebook opens offline. */
export const ACCOUNT_KEY = 'nl-vocab:account'
export interface Account {
  username: string
  /** Anyone with this code can see the notebook. It cannot change it. */
  shareCode: string
}

/** A failed request. The status says if the login was refused (401) or the server failed. */
export class ApiError extends Error {
  status: number

  constructor(message: string, status: number) {
    super(message)
    this.status = status
  }
}

export function storedToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_KEY)
  } catch {
    return null
  }
}

export function rememberToken(token: string | null): void {
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token)
    else localStorage.removeItem(TOKEN_KEY)
  } catch {
    // Private mode can block storage. The session works until the page closes.
  }
}

/** The saved user of this browser, or null when there is none. */
export function storedAccount(): Account | null {
  try {
    const raw = localStorage.getItem(ACCOUNT_KEY)
    if (!raw) return null
    const value = JSON.parse(raw) as Partial<Account>
    if (typeof value.username !== 'string' || typeof value.shareCode !== 'string') return null
    return { username: value.username, shareCode: value.shareCode }
  } catch {
    return null
  }
}

export function rememberAccount(account: Account | null): void {
  try {
    if (account) localStorage.setItem(ACCOUNT_KEY, JSON.stringify(account))
    else localStorage.removeItem(ACCOUNT_KEY)
  } catch {
    // Private mode can block storage. The session works until the page closes.
  }
}

async function call<T>(
  path: string,
  options: { method?: string; body?: unknown; auth?: boolean } = {},
): Promise<T> {
  const headers: Record<string, string> = {}
  if (options.body !== undefined) headers['Content-Type'] = 'application/json'
  if (options.auth !== false) {
    const token = storedToken()
    if (token) headers.Authorization = `Bearer ${token}`
  }
  const response = await fetch(path, {
    method: options.method ?? 'GET',
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  })
  let payload: unknown = null
  try {
    payload = await response.json()
  } catch {
    payload = null
  }
  if (!response.ok) {
    const message = (payload as { error?: string } | null)?.error
    throw new ApiError(message ?? `The server answered ${response.status}.`, response.status)
  }
  return payload as T
}

async function auth(
  path: '/api/auth/register' | '/api/auth/login',
  username: string,
  password: string,
): Promise<{ token: string; account: Account }> {
  const result = await call<{ token: string; username: string; shareCode: string }>(path, {
    method: 'POST',
    body: { username, password },
    auth: false,
  })
  return {
    token: result.token,
    account: { username: result.username, shareCode: result.shareCode },
  }
}

export function register(
  username: string,
  password: string,
): Promise<{ token: string; account: Account }> {
  return auth('/api/auth/register', username, password)
}

export function login(
  username: string,
  password: string,
): Promise<{ token: string; account: Account }> {
  return auth('/api/auth/login', username, password)
}

export async function logout(): Promise<void> {
  await call('/api/auth/logout', { method: 'POST' })
}

export async function changePassword(
  currentPassword: string,
  newPassword: string,
): Promise<void> {
  await call('/api/auth/password', { method: 'POST', body: { currentPassword, newPassword } })
}

export async function fetchMe(): Promise<Account> {
  const result = await call<{ username: string; shareCode: string }>('/api/me')
  return { username: result.username, shareCode: result.shareCode }
}

function notebookText(value: unknown): string | null {
  return typeof value === 'string' && value ? value : null
}

export async function fetchNotebook(): Promise<string | null> {
  const result = await call<{ notebook?: string | null }>('/api/notebook')
  return notebookText(result.notebook)
}

export async function saveNotebook(app: unknown): Promise<void> {
  await call('/api/notebook', { method: 'PUT', body: app })
}

export async function newShareCode(): Promise<string> {
  const result = await call<{ shareCode: string }>('/api/share/new', { method: 'POST' })
  return result.shareCode
}

/** Read a notebook with a share code. This is view only. */
export async function fetchShared(
  code: string,
): Promise<{ owner: string; notebook: string | null }> {
  const clean = normaliseShareCode(code)
  const result = await call<{ owner: string; notebook?: string | null }>(
    `/api/share?code=${encodeURIComponent(clean)}`,
    { auth: false },
  )
  return {
    owner: result.owner,
    notebook: notebookText(result.notebook),
  }
}

/** Keep only letters and numbers, so a typed code matches a copied one. */
export function normaliseShareCode(raw: string): string {
  return raw.toLowerCase().replace(/[^a-z0-9]/g, '')
}

/** Show a code in groups, so it is easy to read out loud. */
export function displayCode(code: string): string {
  return code.toUpperCase().replace(/(.{4})(?=.)/g, '$1-')
}

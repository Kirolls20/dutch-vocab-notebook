import { useCallback, useEffect, useRef, useState, type Dispatch, type SetStateAction } from 'react'
import type { AppData } from '../types'
import { freshData } from './storage'
import {
  ApiError,
  changePassword as apiChangePassword,
  fetchMe,
  login as apiLogin,
  logout as apiLogout,
  newShareCode,
  register as apiRegister,
  rememberAccount,
  rememberToken,
  storedAccount,
  storedToken,
  type Account,
} from './notebookStore'
import { loadRemote, mergeNotebook, saveRemote } from './sync'

export type SyncStatus = 'idle' | 'working' | 'synced' | 'error'

export interface AccountState {
  /** The logged-in user, or null when nobody is logged in. */
  account: Account | null
  /** False while the app checks for an old login on start. */
  ready: boolean
  status: SyncStatus
  message: string | null
  lastSyncedAt: number | null
  register: (username: string, password: string) => Promise<void>
  login: (username: string, password: string) => Promise<void>
  logout: () => void
  syncNow: () => void
  rotateShare: () => void
  /** True when the password changed. */
  changePassword: (currentPassword: string, newPassword: string) => Promise<boolean>
}

interface LoginResult {
  token: string
  account: Account
}

function errorText(error: unknown): string {
  const text = error instanceof Error ? error.message : String(error)
  if (/fetch|network|load failed/i.test(text))
    return 'No internet, or the server is off. Try again.'
  return text
}

/** True when both notebooks hold the same data. */
function sameNotebook(a: AppData, b: AppData): boolean {
  return JSON.stringify(a) === JSON.stringify(b)
}

export function useAccount(
  data: AppData,
  setData: Dispatch<SetStateAction<AppData>>,
): AccountState {
  // A remembered account opens the notebook at once, even with no internet.
  const [account, setAccount] = useState<Account | null>(() =>
    storedToken() ? storedAccount() : null,
  )
  const [ready, setReady] = useState(() => !storedToken() || storedAccount() !== null)
  const [status, setStatus] = useState<SyncStatus>('idle')
  const [message, setMessage] = useState<string | null>(null)
  const [lastSyncedAt, setLastSyncedAt] = useState<number | null>(null)

  const dataRef = useRef(data)
  dataRef.current = data
  const accountRef = useRef<Account | null>(null)
  /** Data that came from the server. It is already saved, so it is not sent back. */
  const appliedRef = useRef<AppData | null>(null)
  /** Data that this device knows is on the server. */
  const savedRef = useRef<AppData | null>(null)
  /** One write at a time, in order, so an old write never lands after a new one. */
  const chainRef = useRef<Promise<void>>(Promise.resolve())
  /**
   * Goes up on every login, logout and start. A task only changes the notebook
   * when its session number is still the current one. So work for an old user
   * can never touch the notebook of the next user.
   */
  const sessionRef = useRef(0)

  /** Run a sync task after the tasks that are already waiting. */
  const run = useCallback((task: () => Promise<void>) => {
    chainRef.current = chainRef.current.then(task, task).catch(() => undefined)
  }, [])

  /** Forget the login in this browser and remove the user's words from it. */
  const endSession = useCallback(() => {
    sessionRef.current += 1
    rememberToken(null)
    rememberAccount(null)
    accountRef.current = null
    appliedRef.current = null
    savedRef.current = null
    setAccount(null)
    setLastSyncedAt(null)
    setStatus('idle')
    setMessage(null)
    // The server keeps the words. Only the theme stays, so the home page looks the same.
    const fresh = freshData()
    setData({
      ...fresh,
      settings: { ...fresh.settings, theme: dataRef.current.settings.theme },
    })
  }, [setData])

  /** Send this device's notebook to the server, unless it is already there. */
  const push = useCallback(async () => {
    if (!accountRef.current) return
    const session = sessionRef.current
    const snapshot = dataRef.current
    if (snapshot === savedRef.current) return
    setStatus('working')
    setMessage(null)
    try {
      await saveRemote(snapshot)
      if (sessionRef.current !== session) return
      savedRef.current = snapshot
      setStatus('synced')
      setLastSyncedAt(Date.now())
    } catch (error) {
      if (sessionRef.current !== session) return
      if (error instanceof ApiError && error.status === 401) {
        endSession()
        return
      }
      setStatus('error')
      setMessage(errorText(error))
    }
  }, [endSession])

  /** Read the saved copy, merge it, and write the result back only when needed. */
  const syncFor = useCallback(async () => {
    if (!accountRef.current) return
    const session = sessionRef.current
    setStatus('working')
    setMessage(null)
    try {
      const remote = await loadRemote()
      if (sessionRef.current !== session) return
      const local = dataRef.current
      if (!remote) {
        await saveRemote(local)
        if (sessionRef.current !== session) return
        savedRef.current = local
      } else {
        const merged = mergeNotebook(local, remote)
        if (merged.changed) {
          appliedRef.current = merged.data
          setData(merged.data)
        }
        if (merged.changed || !sameNotebook(merged.data, remote)) {
          await saveRemote(merged.data)
          if (sessionRef.current !== session) return
          savedRef.current = merged.data
        } else {
          savedRef.current = local
        }
      }
      setStatus('synced')
      setLastSyncedAt(Date.now())
    } catch (error) {
      if (sessionRef.current !== session) return
      if (error instanceof ApiError && error.status === 401) {
        endSession()
        return
      }
      setStatus('error')
      setMessage(errorText(error))
    }
  }, [endSession, setData])

  /** Start the session from a login result. Never keeps words from before. */
  const begin = useCallback(
    async (result: LoginResult) => {
      const session = ++sessionRef.current
      rememberToken(result.token)
      const remote = await loadRemote()
      if (sessionRef.current !== session) return
      if (remote) {
        appliedRef.current = remote
        savedRef.current = remote
        setData(remote)
      } else {
        // A new account starts empty.
        const fresh = freshData()
        appliedRef.current = fresh
        savedRef.current = null
        setData(fresh)
        await saveRemote(fresh)
        if (sessionRef.current !== session) return
        savedRef.current = fresh
      }
      accountRef.current = result.account
      setAccount(result.account)
      rememberAccount(result.account)
      setStatus('synced')
      setLastSyncedAt(Date.now())
    },
    [setData],
  )

  const startSession = useCallback(
    async (callApi: () => Promise<LoginResult>) => {
      setStatus('working')
      setMessage(null)
      try {
        await begin(await callApi())
      } catch (error) {
        rememberToken(null)
        accountRef.current = null
        setStatus('error')
        setMessage(errorText(error))
      }
    },
    [begin],
  )

  const register = useCallback(
    (username: string, password: string) =>
      startSession(() => apiRegister(username, password)),
    [startSession],
  )

  const login = useCallback(
    (username: string, password: string) => startSession(() => apiLogin(username, password)),
    [startSession],
  )

  // Restore the login on start.
  useEffect(() => {
    if (!storedToken()) {
      setReady(true)
      return
    }
    const cached = storedAccount()
    if (cached) {
      // Open the notebook now. The server check runs after and waits for the net.
      accountRef.current = cached
      setAccount(cached)
      setReady(true)
    }
    let active = true
    fetchMe()
      .then((me) => {
        if (!active) return
        accountRef.current = me
        setAccount(me)
        rememberAccount(me)
        setReady(true)
        void run(() => syncFor())
      })
      .catch((error: unknown) => {
        if (!active) return
        if (error instanceof ApiError && error.status === 401) {
          // The server no longer knows this login.
          endSession()
          setReady(true)
          return
        }
        // Server out of reach. With a saved account the notebook stays open.
        setReady(true)
      })
    return () => {
      active = false
    }
  }, [endSession, run, syncFor])

  // Send local changes to the server shortly after they happen.
  useEffect(() => {
    if (!account) return
    // This data came from the server and syncFor already saved it.
    if (data === appliedRef.current) return
    const timer = window.setTimeout(() => {
      void run(() => push())
    }, 900)
    return () => window.clearTimeout(timer)
  }, [data, account, run, push])

  // Look for changes from other devices when you come back, and every 20 s.
  // Also sync as soon as the internet comes back.
  useEffect(() => {
    if (!account) return
    const pull = () => {
      if (document.visibilityState === 'hidden' || !navigator.onLine) return
      void run(() => syncFor())
    }
    const onOnline = () => {
      void run(() => syncFor())
    }
    const timer = window.setInterval(pull, 20000)
    window.addEventListener('focus', pull)
    window.addEventListener('online', onOnline)
    return () => {
      window.clearInterval(timer)
      window.removeEventListener('focus', pull)
      window.removeEventListener('online', onOnline)
    }
  }, [account, run, syncFor])

  const logout = useCallback(() => {
    void apiLogout().catch(() => undefined)
    endSession()
  }, [endSession])

  const syncNow = useCallback(() => {
    void run(() => syncFor())
  }, [run, syncFor])

  const changePassword = useCallback(
    async (currentPassword: string, newPassword: string): Promise<boolean> => {
      setStatus('working')
      setMessage(null)
      try {
        await apiChangePassword(currentPassword, newPassword)
        setStatus('synced')
        return true
      } catch (error) {
        setStatus('error')
        setMessage(errorText(error))
        return false
      }
    },
    [],
  )

  const rotateShare = useCallback(() => {
    void (async () => {
      try {
        const shareCode = await newShareCode()
        setAccount((current) => {
          if (!current) return current
          const next = { ...current, shareCode }
          accountRef.current = next
          rememberAccount(next)
          return next
        })
      } catch (error) {
        setStatus('error')
        setMessage(errorText(error))
      }
    })()
  }, [])

  return {
    account,
    ready,
    status,
    message,
    lastSyncedAt,
    register,
    login,
    logout,
    syncNow,
    rotateShare,
    changePassword,
  }
}

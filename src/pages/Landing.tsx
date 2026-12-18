import { useRef, useState } from 'react'
import { normaliseShareCode } from '../lib/notebookStore'
import type { AccountState } from '../lib/useAccount'

type Mode = 'login' | 'register'

const FEATURES = [
  {
    icon: '🔒',
    title: 'Your own private notebook',
    text: 'Log in and your words stay yours. No one else can see or change them.',
  },
  {
    icon: '🔊',
    title: 'Hear every word',
    text: 'Play the Dutch pronunciation. Slow it down when a word is hard.',
  },
  {
    icon: '⏰',
    title: 'Review at the right time',
    text: 'Flashcards come back just before you forget them.',
  },
  {
    icon: '👀',
    title: 'Share to show',
    text: 'Send a share code. Others can look at your notebook, but not change it.',
  },
]

export default function Landing({ account }: { account: AccountState }) {
  const [mode, setMode] = useState<Mode>('login')
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [code, setCode] = useState('')
  const [codeError, setCodeError] = useState<string | null>(null)
  const formRef = useRef<HTMLElement>(null)
  const busy = account.status === 'working'

  const openShared = (event: React.FormEvent) => {
    event.preventDefault()
    // Accept a code, or a full link that has ?share=CODE in it.
    const fromLink = code.match(/[?&]share=([^&#\s]+)/)?.[1] ?? code
    const clean = normaliseShareCode(fromLink)
    if (clean.length !== 12) {
      setCodeError('A share code has 12 letters and numbers.')
      return
    }
    window.location.href = `${window.location.pathname}?share=${clean}`
  }

  const go = (next: Mode) => {
    setMode(next)
    formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })
  }

  const submit = (event: React.FormEvent) => {
    event.preventDefault()
    const name = username.trim()
    if (!name || !password) return
    if (mode === 'login') void account.login(name, password)
    else void account.register(name, password)
  }

  return (
    <div className="landing">
      <header className="landing-header">
        <div className="landing-brand">
          <span className="brand-mark">NL</span>
          <span className="brand-text">Nederlands</span>
        </div>
        <div className="row gap-sm">
          <button className="btn btn-ghost btn-sm" onClick={() => go('login')}>
            Log in
          </button>
          <button className="btn btn-primary btn-sm" onClick={() => go('register')}>
            Sign up
          </button>
        </div>
      </header>

      <main className="landing-main">
        <section className="landing-hero">
          <span className="landing-eyebrow">Dutch vocabulary notebook</span>
          <h1>Learn Dutch words that stay with you.</h1>
          <p className="landing-lead">
            Save a word. Hear how it sounds. Review it at the right time. Your own private notebook
            follows you to every device.
          </p>
          <div className="row gap-sm wrap landing-cta">
            <button className="btn btn-primary" onClick={() => go('register')}>
              Create free account
            </button>
            <button className="btn" onClick={() => go('login')}>
              I already have an account
            </button>
          </div>
        </section>

        <section className="landing-features">
          {FEATURES.map((feature) => (
            <article key={feature.title} className="landing-feature">
              <span className="landing-icon" aria-hidden="true">
                {feature.icon}
              </span>
              <h2>{feature.title}</h2>
              <p className="muted small">{feature.text}</p>
            </article>
          ))}
        </section>

        <section className="landing-auth card" ref={formRef} id="join">
          <div className="landing-tabs" role="tablist" aria-label="Account">
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'login'}
              className={mode === 'login' ? 'is-active' : ''}
              onClick={() => setMode('login')}
            >
              Log in
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'register'}
              className={mode === 'register' ? 'is-active' : ''}
              onClick={() => setMode('register')}
            >
              Create account
            </button>
          </div>
          <form className="sync-form" onSubmit={submit}>
            <label className="field">
              <span>Username</span>
              <input
                className="input"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="For example sara"
                autoComplete="username"
                spellCheck={false}
              />
            </label>
            <label className="field">
              <span>Password</span>
              <input
                className="input"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="At least 6 characters"
                autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
              />
            </label>
            <button className="btn btn-primary" type="submit" disabled={busy}>
              {busy ? 'Please wait…' : mode === 'login' ? 'Log in' : 'Create account'}
            </button>
          </form>
          <p className="muted tiny mt">
            {mode === 'login'
              ? 'New here? Choose Create account.'
              : 'Use 3 to 24 letters or numbers for the username. Use at least 6 characters for the password.'}
          </p>
          {account.message && <p className="error">{account.message}</p>}
        </section>

        <section className="landing-auth card" id="share">
          <div className="card-head">
            <h2>Got a share code?</h2>
          </div>
          <p className="muted small">
            Paste a share code or a share link to look at someone's notebook. You can see it, but
            not change it. No account is needed.
          </p>
          <form className="sync-form mt" onSubmit={openShared}>
            <label className="field">
              <span>Share code</span>
              <input
                className="input"
                value={code}
                onChange={(e) => {
                  setCode(e.target.value)
                  setCodeError(null)
                }}
                placeholder="For example ABCD-EFGH-2345"
                spellCheck={false}
              />
            </label>
            <button className="btn" type="submit">
              View notebook
            </button>
          </form>
          {codeError && <p className="error">{codeError}</p>}
        </section>
      </main>

      <footer className="landing-footer muted tiny">
        Nederlands — a calm place to grow your Dutch vocabulary.
      </footer>
    </div>
  )
}

import { useState } from 'react'
import { displayCode } from '../lib/notebookStore'
import type { AccountState } from '../lib/useAccount'

const STATUS_LABEL: Record<AccountState['status'], string> = {
  idle: 'Ready',
  working: 'Saving…',
  synced: 'On',
  error: 'Problem',
}

export default function AccountCard({ account }: { account: AccountState }) {
  const [copied, setCopied] = useState<'code' | 'link' | null>(null)
  const [showPassword, setShowPassword] = useState(false)
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [passwordSaved, setPasswordSaved] = useState(false)
  const busy = account.status === 'working'
  const current = account.account
  if (!current) return null

  const submitPassword = (event: React.FormEvent) => {
    event.preventDefault()
    if (!currentPassword || !newPassword) return
    void account.changePassword(currentPassword, newPassword).then((ok) => {
      if (!ok) return
      setCurrentPassword('')
      setNewPassword('')
      setShowPassword(false)
      setPasswordSaved(true)
      window.setTimeout(() => setPasswordSaved(false), 3000)
    })
  }

  const copy = (kind: 'code' | 'link') => {
    const text =
      kind === 'code'
        ? current.shareCode
        : `${window.location.origin}${window.location.pathname}?share=${current.shareCode}`
    void navigator.clipboard?.writeText(text).then(
      () => {
        setCopied(kind)
        window.setTimeout(() => setCopied(null), 1600)
      },
      () => setCopied(null),
    )
  }

  return (
    <section className="card">
      <div className="card-head">
        <h2>Account</h2>
        <span className="muted tiny">{STATUS_LABEL[account.status]}</span>
      </div>

      <p className="muted small">
        You are signed in as <strong>{current.username}</strong>. Your notebook is private. It syncs
        to your other devices when you log in there.
      </p>
      <div className="mt">
        <p className="muted small">
          Share code. Anyone with this code can <strong>see</strong> your notebook. They cannot
          change it.
        </p>
        <div className="row gap-sm wrap mt">
          <code className="sync-code">{displayCode(current.shareCode)}</code>
          <button className="btn btn-ghost btn-sm" onClick={() => copy('code')}>
            {copied === 'code' ? 'Copied' : 'Copy code'}
          </button>
          <button className="btn btn-ghost btn-sm" onClick={() => copy('link')}>
            {copied === 'link' ? 'Copied' : 'Copy link'}
          </button>
          <button className="btn btn-ghost btn-sm" onClick={account.rotateShare} disabled={busy}>
            New code
          </button>
        </div>
        <p className="muted tiny mt">
          A new code stops the old link from working. Keep the code private if you do not want others
          to see your words.
        </p>
      </div>
      <p className="muted tiny">
        {account.lastSyncedAt
          ? `Last sync ${new Date(account.lastSyncedAt).toLocaleTimeString()}`
          : 'Waiting for the first sync.'}
      </p>
      {account.message && <p className="error">{account.message}</p>}
      <div className="row gap-sm wrap mt">
        <button className="btn btn-sm" onClick={account.syncNow} disabled={busy}>
          Sync now
        </button>
        <button
          className="btn btn-ghost btn-sm"
          onClick={() => setShowPassword((value) => !value)}
        >
          {showPassword ? 'Cancel' : 'Change password'}
        </button>
        <button className="btn btn-ghost btn-sm" onClick={account.logout}>
          Sign out
        </button>
      </div>
      {passwordSaved && <p className="muted small mt">Password changed.</p>}
      {showPassword && (
        <form className="sync-form mt" onSubmit={submitPassword}>
          <label className="field">
            <span>Current password</span>
            <input
              className="input"
              type="password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              autoComplete="current-password"
            />
          </label>
          <label className="field">
            <span>New password</span>
            <input
              className="input"
              type="password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="At least 6 characters"
              autoComplete="new-password"
            />
          </label>
          <div className="row gap-sm wrap">
            <button className="btn btn-primary btn-sm" type="submit" disabled={busy}>
              Save password
            </button>
          </div>
          <p className="muted tiny">Other devices are signed out. This device stays signed in.</p>
        </form>
      )}
    </section>
  )
}

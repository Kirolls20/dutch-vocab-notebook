import { useRef, useState } from 'react'
import SpeakButton from '../components/SpeakButton'
import AccountCard from '../components/AccountCard'
import { dueCount, addedThisWeek, reviewsToday } from '../lib/stats'
import { dayKey, formatDate } from '../lib/date'
import { downloadBackup, parseBackup } from '../lib/backup'
import type { Settings, Word } from '../types'
import type { AccountState } from '../lib/useAccount'
import { CATEGORIES } from '../types'

interface Props {
  words: Word[]
  settings: Settings
  reviews: Record<string, number>
  onSettings: (patch: Partial<Settings>) => void
  onStartReview: () => void
  onAddWord: () => void
  onEditWord: (word: Word) => void
  onImportWords: (words: Word[]) => { added: number; updated: number }
  account: AccountState
  readOnly?: boolean
}

export default function Dashboard({
  words,
  settings,
  reviews,
  onSettings,
  onStartReview,
  onAddWord,
  onEditWord,
  onImportWords,
  account,
  readOnly = false,
}: Props) {
  const fileRef = useRef<HTMLInputElement>(null)
  const [importMessage, setImportMessage] = useState<{ kind: 'ok' | 'error'; text: string } | null>(
    null,
  )

  const handleImport = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    try {
      const text = await file.text()
      const incoming = parseBackup(text, file.size)
      const result = onImportWords(incoming)
      setImportMessage({
        kind: 'ok',
        text: `Imported ${incoming.length} word${incoming.length === 1 ? '' : 's'}: ${result.added} new, ${result.updated} updated.`,
      })
    } catch (error) {
      setImportMessage({
        kind: 'error',
        text: error instanceof Error ? error.message : 'Could not read this file.',
      })
    }
  }
  const total = words.length
  const learned = words.filter((w) => w.status === 'learned').length
  const learning = total - learned
  const added = addedThisWeek(words)
  const due = dueCount(words)
  const doneToday = reviewsToday(reviews)
  const goal = settings.dailyGoal
  const progress = Math.min(100, Math.round((doneToday / goal) * 100))
  const recent = [...words].sort((a, b) => b.createdAt - a.createdAt).slice(0, 5)

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <h1>Dashboard</h1>
          <p className="muted">Your Dutch notebook at a glance.</p>
        </div>
        {!readOnly && (
          <button className="btn btn-primary" onClick={onAddWord}>
            + Add word
          </button>
        )}
      </header>

      <div className="stats">
        <Stat label="Total saved" value={total} />
        <Stat label="Learned" value={learned} tone="good" />
        <Stat label="Still learning" value={learning} tone="warn" />
        <Stat label="Added this week" value={added} />
        <Stat label="Due for review" value={due} tone="accent" />
      </div>

      <div className="grid-2">
        <section className="card">
          <div className="card-head">
            <h2>Today</h2>
            <span className="muted small">
              {doneToday} / {goal} reviews
            </span>
          </div>
          <div className="progress" role="progressbar" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100}>
            <div className="progress-fill" style={{ width: `${progress}%` }} />
          </div>
          <p className="muted small">
            {progress >= 100
              ? 'Daily goal reached. Good work.'
              : `${goal - doneToday} more review${goal - doneToday === 1 ? '' : 's'} to reach your goal.`}
          </p>
          {!readOnly && (
            <div className="row gap-sm wrap mt">
              <button className="btn btn-primary" onClick={onStartReview} disabled={total === 0}>
                {due > 0 ? `Review ${due} word${due === 1 ? '' : 's'}` : 'Start practice'}
              </button>
              <button className="btn btn-ghost" onClick={onAddWord}>
                Add a word
              </button>
            </div>
          )}
        </section>

        {!readOnly && (
        <section className="card">
          <div className="card-head">
            <h2>Settings</h2>
          </div>
          <div className="settings-row">
            <label htmlFor="goal">Daily goal (reviews)</label>
            <input
              id="goal"
              className="input input-sm"
              type="number"
              min={1}
              max={500}
              value={goal}
              onChange={(e) => {
                const value = Number(e.target.value)
                if (Number.isFinite(value) && value > 0) onSettings({ dailyGoal: Math.round(value) })
              }}
            />
          </div>
          <div className="settings-row">
            <label htmlFor="rate">Voice speed</label>
            <select
              id="rate"
              className="input input-sm"
              value={settings.rate}
              onChange={(e) => onSettings({ rate: Number(e.target.value) })}
            >
              <option value={0.7}>Slow (0.7×)</option>
              <option value={0.8}>Relaxed (0.8×)</option>
              <option value={0.9}>Normal (0.9×)</option>
              <option value={1}>Fast (1×)</option>
            </select>
          </div>
          <div className="settings-row">
            <label htmlFor="auto-lookup">Automatic meaning and examples</label>
            <input
              id="auto-lookup"
              className="checkbox"
              type="checkbox"
              checked={settings.autoLookup}
              onChange={(e) => onSettings({ autoLookup: e.target.checked })}
            />
          </div>
          <div className="settings-row">
            <label htmlFor="theme">Theme</label>
            <select
              id="theme"
              className="input input-sm"
              value={settings.theme}
              onChange={(e) => onSettings({ theme: e.target.value as Settings['theme'] })}
            >
              <option value="system">System</option>
              <option value="light">Light</option>
              <option value="dark">Dark</option>
            </select>
          </div>
        </section>
        )}
      </div>

      <section className="card">
        <div className="card-head">
          <h2>Recently added</h2>
        </div>
        {recent.length === 0 ? (
          <p className="muted">
            No words yet. Use <strong>Add word</strong> to save your first Dutch word. Only the word and
            its meaning are required.
          </p>
        ) : (
          <ul className="recent-list">
            {recent.map((word) => (
              <li key={word.id} className="recent-item">
                <SpeakButton text={word.dutch} rate={settings.rate} compact />
                <button
                  className="recent-text"
                  onClick={() => {
                    if (!readOnly) onEditWord(word)
                  }}
                >
                  <span className="recent-dutch">{word.dutch}</span>
                  <span className="muted small">
                    {word.english}
                    {word.arabic ? ` · ${word.arabic}` : ''}
                  </span>
                </button>
                <span className="muted tiny">{formatDate(word.createdAt)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      {!readOnly && <AccountCard account={account} />}

      {!readOnly && (
      <section className="card">
        <div className="card-head">
          <h2>Backup</h2>
          <span className="muted tiny">JSON file</span>
        </div>
        <p className="muted small">
          Export a copy of all your words. Import adds words back: a word with the same ID is
          replaced, other words are added.
        </p>
        <div className="row gap-sm wrap mt">
          <button
            className="btn"
            onClick={() => downloadBackup(words)}
            disabled={words.length === 0}
          >
            Export JSON
          </button>
          <button className="btn" onClick={() => fileRef.current?.click()}>
            Import JSON
          </button>
          <input
            ref={fileRef}
            className="file-input"
            type="file"
            accept="application/json,.json"
            onChange={handleImport}
            aria-label="Import a JSON backup"
          />
        </div>
        {importMessage && (
          <p className={importMessage.kind === 'ok' ? 'muted small mt' : 'error'}>{importMessage.text}</p>
        )}
      </section>
      )}

      <p className="muted tiny">
        Categories: {CATEGORIES.join(' · ')}. Today: {dayKey()}.
      </p>
    </div>
  )
}

function Stat({
  label,
  value,
  tone,
}: {
  label: string
  value: number
  tone?: 'good' | 'warn' | 'accent'
}) {
  return (
    <div className={`stat${tone ? ` stat-${tone}` : ''}`}>
      <span className="stat-value">{value}</span>
      <span className="stat-label">{label}</span>
    </div>
  )
}

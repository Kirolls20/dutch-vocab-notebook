import { useCallback, useEffect, useMemo, useState } from 'react'
import Dashboard from './pages/Dashboard'
import WordsPage from './pages/WordsPage'
import PhrasesPage from './pages/PhrasesPage'
import ReviewPage from './pages/ReviewPage'
import Landing from './pages/Landing'
import Modal from './components/Modal'
import WordForm from './components/WordForm'
import { cleanAppData, createWord, loadData, saveData } from './lib/storage'
import { useAccount } from './lib/useAccount'
import { fetchShared } from './lib/notebookStore'
import { schedule } from './lib/srs'
import { dayKey } from './lib/date'
import {
  getDutchVoice,
  getOnlineVoiceStatus,
  isSpeechSupported,
  onVoicesChanged,
  type OnlineVoiceStatus,
} from './lib/speech'
import type { AppData, Grade, Kind, Settings, Word, WordInput } from './types'
import { dueCount } from './lib/stats'

type View = 'dashboard' | 'words' | 'phrases' | 'review'

export default function App() {
  const [data, setData] = useState<AppData>(() => loadData())
  const [view, setView] = useState<View>('dashboard')
  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<Word | null>(null)
  const [formKind, setFormKind] = useState<Kind>('word')
  const [toast, setToast] = useState<string | null>(null)
  const [voiceMissing, setVoiceMissing] = useState(false)
  const [onlineVoice, setOnlineVoice] = useState<OnlineVoiceStatus>('checking')

  // A share link (?share=CODE) opens a notebook in view-only mode.
  const shareCode = useMemo(() => new URLSearchParams(window.location.search).get('share'), [])
  const [shared, setShared] = useState<{ owner: string; data: AppData } | null>(null)
  const [shareError, setShareError] = useState<string | null>(null)
  const [shareLoading, setShareLoading] = useState(Boolean(shareCode))

  const account = useAccount(data, setData)

  useEffect(() => {
    if (!shareCode) return
    let active = true
    fetchShared(shareCode)
      .then((result) => {
        if (!active) return
        if (!result.notebook) {
          setShareError('This notebook is empty.')
          return
        }
        setShared({ owner: result.owner, data: cleanAppData(JSON.parse(result.notebook)) })
      })
      .catch((error: unknown) => {
        if (!active) return
        setShareError(error instanceof Error ? error.message : 'Could not load the notebook.')
      })
      .finally(() => {
        if (active) setShareLoading(false)
      })
    return () => {
      active = false
    }
  }, [shareCode])

  const readOnly = shared !== null
  const shown = shared ? shared.data : data

  useEffect(() => {
    if (readOnly) return
    saveData(data)
  }, [data, readOnly])

  useEffect(() => {
    const media = window.matchMedia('(prefers-color-scheme: dark)')
    const apply = () => {
      const theme = shown.settings.theme
      const dark = theme === 'dark' || (theme === 'system' && media.matches)
      document.documentElement.dataset.theme = dark ? 'dark' : 'light'
    }
    apply()
    if (shown.settings.theme !== 'system') return
    media.addEventListener('change', apply)
    return () => media.removeEventListener('change', apply)
  }, [shown.settings.theme])

  useEffect(() => {
    if (!isSpeechSupported()) {
      setVoiceMissing(true)
      return
    }
    const update = () => setVoiceMissing(getDutchVoice() === null)
    update()
    // Voices can load late in some browsers.
    const timer = window.setTimeout(update, 1200)
    const unsubscribe = onVoicesChanged(update)
    return () => {
      window.clearTimeout(timer)
      unsubscribe()
    }
  }, [])

  useEffect(() => {
    let active = true
    getOnlineVoiceStatus().then((status) => {
      if (active) setOnlineVoice(status)
    })
    return () => {
      active = false
    }
  }, [])

  useEffect(() => {
    if (!toast) return
    const timer = window.setTimeout(() => setToast(null), 2200)
    return () => window.clearTimeout(timer)
  }, [toast])

  const due = useMemo(() => dueCount(shown.words), [shown.words])

  const openAdd = useCallback(
    (kind: Kind = 'word') => {
      if (readOnly) return
      setEditing(null)
      setFormKind(kind)
      setFormOpen(true)
    },
    [readOnly],
  )

  const openEdit = useCallback(
    (word: Word) => {
      if (readOnly) return
      setEditing(word)
      setFormOpen(true)
    },
    [readOnly],
  )

  const addWord = useCallback(
    (input: WordInput) => {
      const word = createWord(input)
      setData((current) => ({ ...current, words: [word, ...current.words] }))
      setToast(`“${word.dutch}” saved`)
      return word
    },
    [],
  )

  const quickAdd = useCallback(
    (kind: Kind, dutch: string, english: string) => {
      if (readOnly) return
      addWord({
        kind,
        dutch,
        english,
        arabic: '',
        soundHint: '',
        pos: kind === 'phrase' ? 'phrase' : 'other',
        plural: '',
        pastTense: '',
        pastParticiple: '',
        example: '',
        exampleTranslation: '',
        notes: '',
        category: kind === 'phrase' ? 'Conversations' : 'General Vocabulary',
      })
    },
    [addWord, readOnly],
  )

  const updateWord = useCallback((word: Word) => {
    setData((current) => ({
      ...current,
      words: current.words.map((w) =>
        w.id === word.id ? { ...word, updatedAt: Date.now() } : w,
      ),
    }))
    setToast('Changes saved')
  }, [])

  const patchWord = useCallback((id: string, patch: Partial<Word>) => {
    if (readOnly) return
    setData((current) => ({
      ...current,
      words: current.words.map((w) =>
        w.id === id ? { ...w, ...patch, updatedAt: Date.now() } : w,
      ),
    }))
  }, [readOnly])

  const deleteWord = useCallback((word: Word) => {
    const now = Date.now()
    setData((current) => ({
      ...current,
      words: current.words.filter((w) => w.id !== word.id),
      tombstones: { ...current.tombstones, [word.id]: now },
    }))
    setToast(`“${word.dutch}” deleted`)
    setFormOpen(false)
  }, [])

  const gradeWord = useCallback((id: string, grade: Grade) => {
    const now = Date.now()
    setData((current) => ({
      ...current,
      words: current.words.map((w) =>
        w.id === id
          ? { ...w, srs: schedule(w.srs, grade, now), updatedAt: now }
          : w,
      ),
      reviews: {
        ...current.reviews,
        [dayKey()]: (current.reviews[dayKey()] ?? 0) + 1,
      },
    }))
  }, [])

  const importWords = useCallback(
    (incoming: Word[]) => {
      const incomingIds = new Set(incoming.map((word) => word.id))
      const existingIds = new Set(data.words.map((word) => word.id))
      let updated = 0
      for (const word of incoming) {
        if (existingIds.has(word.id)) updated += 1
      }
      const words = [...incoming, ...data.words.filter((word) => !incomingIds.has(word.id))]
      const tombstones = { ...data.tombstones }
      for (const id of incomingIds) delete tombstones[id]
      setData((current) => ({ ...current, words, tombstones }))
      return { added: incoming.length - updated, updated }
    },
    [data.words],
  )

  const updateSettings = useCallback(
    (patch: Partial<Settings>) => {
      if (readOnly) return
      setData((current) => ({
        ...current,
        settings: { ...current.settings, ...patch },
      }))
    },
    [readOnly],
  )

  const closeForm = useCallback(() => setFormOpen(false), [])

  const formSubmit = (values: WordInput) => {
    if (editing) {
      updateWord({ ...editing, ...values })
    } else {
      addWord(values)
    }
    setFormOpen(false)
  }

  if (shareCode && (shareLoading || shareError)) {
    return (
      <div className="app">
        <main className="app-main">
          <div className="page">
            <div className="empty card">
              <h2>{shareLoading ? 'Loading notebook…' : 'Notebook not found'}</h2>
              {shareError && <p className="muted">{shareError}</p>}
              <p className="mt">
                <a href={window.location.pathname}>Open my own notebook</a>
              </p>
            </div>
          </div>
        </main>
      </div>
    )
  }

  if (!readOnly && !account.ready) {
    return (
      <div className="app">
        <main className="app-main">
          <div className="page">
            <div className="empty card">
              <h2>Loading your notebook…</h2>
            </div>
          </div>
        </main>
      </div>
    )
  }

  if (!readOnly && !account.account) {
    return <Landing account={account} />
  }

  return (
    <div className="app">
      <header className="app-header">
        <div className="header-inner">
          <button className="brand" onClick={() => setView('dashboard')} aria-label="Go to dashboard">
            <span className="brand-mark">NL</span>
            <span className="brand-text">Nederlands</span>
          </button>

          <nav className="nav" aria-label="Main">
            {(
              [
                ['dashboard', 'Dashboard'],
                ['words', 'Words'],
                ['phrases', 'Phrases'],
                ...(readOnly ? [] : [['review', 'Review']]),
              ] as Array<[View, string]>
            ).map(([key, label]) => (
              <button
                key={key}
                className={`nav-btn${view === key ? ' is-active' : ''}`}
                onClick={() => setView(key)}
                aria-current={view === key ? 'page' : undefined}
              >
                {label}
                {key === 'review' && due > 0 && <span className="nav-badge">{due}</span>}
              </button>
            ))}
          </nav>

          <div className="header-actions">
            {!readOnly && (
              <>
                <button className="btn btn-primary btn-sm" onClick={() => openAdd('word')}>
                  + Add
                </button>
                <ThemeToggle
                  theme={shown.settings.theme}
                  onChange={(theme) => updateSettings({ theme })}
                />
                <button
                  className="btn btn-ghost btn-sm"
                  onClick={account.logout}
                  title={
                    account.account ? `Sign out of ${account.account.username}` : 'Sign out'
                  }
                >
                  Sign out
                </button>
              </>
            )}
          </div>
        </div>
      </header>

      {readOnly && shared && (
        <div className="banner banner-info" role="status">
          <strong>View only.</strong> You are looking at {shared.owner}'s notebook. You cannot change
          it. <a href={window.location.pathname}>Open my own notebook</a>
        </div>
      )}

      {voiceMissing && onlineVoice === 'on' && (
        <div className="banner banner-info" role="status">
          <strong>Online Dutch voice in use.</strong> This browser has no Dutch (nl-NL) system voice,
          so pronunciation plays through Azure Speech and needs internet. For offline audio, add a
          Dutch system voice (Windows: Settings → Time &amp; language → Language → add Dutch; macOS:
          Settings → Accessibility → Spoken Content → System Voice → Manage Voices), then reload.
        </div>
      )}

      {voiceMissing && onlineVoice === 'off' && (
        <div className="banner" role="status">
          <strong>No Dutch voice available.</strong> This browser has no Dutch system voice, and the
          online voice is not set up yet. Add a Dutch system voice, or put{' '}
          <code>AZURE_SPEECH_KEY</code> and <code>AZURE_SPEECH_REGION</code> in a <code>.env</code>{' '}
          file (copy <code>.env.example</code>) and restart the app.
        </div>
      )}

      <main className="app-main">
        {view === 'dashboard' && (
          <Dashboard
            words={shown.words}
            settings={shown.settings}
            reviews={shown.reviews}
            onSettings={updateSettings}
            onStartReview={() => setView('review')}
            onAddWord={() => openAdd('word')}
            onEditWord={openEdit}
            onImportWords={importWords}
            account={account}
            readOnly={readOnly}
          />
        )}
        {view === 'words' && (
          <WordsPage
            words={shown.words}
            rate={shown.settings.rate}
            autoLookup={shown.settings.autoLookup}
            readOnly={readOnly}
            onQuickAdd={(dutch, english) => quickAdd('word', dutch, english)}
            onEdit={openEdit}
            onDelete={deleteWord}
            onToggleFavorite={(word) => patchWord(word.id, { favorite: !word.favorite })}
            onToggleStatus={(word) =>
              patchWord(word.id, { status: word.status === 'learned' ? 'learning' : 'learned' })
            }
            onSetExample={(id, example, translation) =>
              patchWord(id, { example, exampleTranslation: translation })
            }
            onOpenForm={() => openAdd('word')}
          />
        )}
        {view === 'phrases' && (
          <PhrasesPage
            phrases={shown.words.filter((word) => word.kind === 'phrase')}
            rate={shown.settings.rate}
            autoLookup={shown.settings.autoLookup}
            readOnly={readOnly}
            onQuickAdd={(dutch, english) => quickAdd('phrase', dutch, english)}
            onEdit={openEdit}
            onDelete={deleteWord}
            onToggleFavorite={(word) => patchWord(word.id, { favorite: !word.favorite })}
            onToggleStatus={(word) =>
              patchWord(word.id, { status: word.status === 'learned' ? 'learning' : 'learned' })
            }
            onSetExample={(id, example, translation) =>
              patchWord(id, { example, exampleTranslation: translation })
            }
            onOpenForm={() => openAdd('phrase')}
          />
        )}
        {view === 'review' && !readOnly && (
          <ReviewPage
            words={shown.words}
            rate={shown.settings.rate}
            onGrade={gradeWord}
            onSetExample={(id, example, translation) =>
              patchWord(id, { example, exampleTranslation: translation })
            }
          />
        )}
      </main>

      <footer className="app-footer muted tiny">
        Your notebook is private and syncs to your other devices. Share your code to let others see
        it, but not change it. Audio uses the Dutch system voice first, then Azure Speech when it is
        set up.
      </footer>

      {formOpen && !readOnly && (
        <Modal
          title={
            editing
              ? `Edit “${editing.dutch}”`
              : formKind === 'phrase'
                ? 'Add a phrase'
                : 'Add a word'
          }
          onClose={closeForm}
        >
          <WordForm
            initial={editing}
            submitLabel={editing ? 'Save changes' : formKind === 'phrase' ? 'Add phrase' : 'Add word'}
            rate={data.settings.rate}
            autoLookup={data.settings.autoLookup}
            defaultKind={formKind}
            onSubmit={formSubmit}
            onCancel={closeForm}
          />
        </Modal>
      )}

      {toast && (
        <div className="toast" role="status">
          {toast}
        </div>
      )}
    </div>
  )
}

function ThemeToggle({
  theme,
  onChange,
}: {
  theme: Settings['theme']
  onChange: (theme: Settings['theme']) => void
}) {
  const isDark =
    theme === 'dark' ||
    (theme === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches)
  return (
    <button
      className="icon-btn"
      onClick={() => onChange(isDark ? 'light' : 'dark')}
      aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
      title={isDark ? 'Light mode' : 'Dark mode'}
    >
      {isDark ? '☀' : '☾'}
    </button>
  )
}

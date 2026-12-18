import { useMemo, useRef, useState } from 'react'
import type { Word } from '../types'
import WordRow from '../components/WordRow'
import { lookUpWord } from '../lib/lookup'

interface Props {
  phrases: Word[]
  rate: number
  autoLookup: boolean
  readOnly?: boolean
  onQuickAdd: (dutch: string, english: string) => void
  onEdit: (word: Word) => void
  onDelete: (word: Word) => void
  onToggleFavorite: (word: Word) => void
  onToggleStatus: (word: Word) => void
  onSetExample: (id: string, example: string, translation: string) => void
  onOpenForm: () => void
}

export default function PhrasesPage({
  phrases,
  rate,
  autoLookup,
  readOnly = false,
  onQuickAdd,
  onEdit,
  onDelete,
  onToggleFavorite,
  onToggleStatus,
  onSetExample,
  onOpenForm,
}: Props) {
  const [query, setQuery] = useState('')
  const [favoritesOnly, setFavoritesOnly] = useState(false)
  const [quickDutch, setQuickDutch] = useState('')
  const [quickEnglish, setQuickEnglish] = useState('')
  const [quickError, setQuickError] = useState('')
  const [lookupNote, setLookupNote] = useState('')
  const dutchRef = useRef<HTMLInputElement>(null)
  const lastLookupWord = useRef('')

  /** Fill the meaning automatically when the user leaves the phrase field. */
  const autoFillMeaning = async () => {
    const phrase = quickDutch.trim()
    if (!autoLookup || quickEnglish.trim() || phrase.length < 2) return
    if (lastLookupWord.current === phrase.toLowerCase()) return
    lastLookupWord.current = phrase.toLowerCase()
    setLookupNote('Looking up the meaning…')
    try {
      const result = await lookUpWord(phrase)
      setQuickEnglish((current) => (current.trim() ? current : result.translation))
      setLookupNote('')
    } catch {
      setLookupNote('Automatic meaning is not available right now.')
    }
  }

  const quickSubmit = (event: React.FormEvent) => {
    event.preventDefault()
    const dutch = quickDutch.trim()
    const english = quickEnglish.trim()
    if (!dutch || !english) {
      setQuickError('The Dutch phrase and the English meaning are both required.')
      return
    }
    if (dutch.length > 120 || english.length > 200) {
      setQuickError('The phrase or meaning is too long.')
      return
    }
    onQuickAdd(dutch, english)
    setQuickDutch('')
    setQuickEnglish('')
    setQuickError('')
    setLookupNote('')
    lastLookupWord.current = ''
    dutchRef.current?.focus()
  }

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return phrases
      .filter((phrase) => {
        if (favoritesOnly && !phrase.favorite) return false
        if (!q) return true
        const haystack = [phrase.dutch, phrase.english, phrase.arabic, phrase.example, phrase.notes]
          .join(' ')
          .toLowerCase()
        return haystack.includes(q)
      })
      .sort((a, b) => b.createdAt - a.createdAt)
  }, [phrases, query, favoritesOnly])

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <h1>Phrases</h1>
          <p className="muted">
            {phrases.length} saved · {filtered.length} shown
          </p>
        </div>
        {!readOnly && (
          <button className="btn btn-primary" onClick={onOpenForm}>
            + Add phrase
          </button>
        )}
      </header>

      {!readOnly && (
      <section className="card quick-add">
        <div className="card-head">
          <h2>Add a useful phrase</h2>
          <span className="muted tiny">Greetings, requests, questions, polite words.</span>
        </div>
        <form onSubmit={quickSubmit} className="quick-form" noValidate>
          <input
            ref={dutchRef}
            className="input"
            value={quickDutch}
            onChange={(e) => {
              setQuickDutch(e.target.value)
              setLookupNote('')
            }}
            onBlur={() => void autoFillMeaning()}
            placeholder="Hoe gaat het?"
            aria-label="Dutch phrase"
            maxLength={120}
          />
          <input
            className="input"
            value={quickEnglish}
            onChange={(e) => setQuickEnglish(e.target.value)}
            placeholder="How are you?"
            aria-label="English meaning"
            maxLength={200}
          />
          <button type="submit" className="btn btn-primary">
            Add
          </button>
        </form>
        {quickError && <p className="error">{quickError}</p>}
        {lookupNote && <p className="muted tiny">{lookupNote}</p>}
        <p className="muted tiny">
          Press Tab after the phrase. The meaning fills in when the online look-up works. Phrases
          appear in Review together with your words.
        </p>
      </section>
      )}

      <div className="toolbar">
        <input
          className="input search"
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search phrases…"
          aria-label="Search phrases"
        />
        <div className="filters">
          <button
            type="button"
            className={`chip-toggle${favoritesOnly ? ' is-on' : ''}`}
            onClick={() => setFavoritesOnly((value) => !value)}
            aria-pressed={favoritesOnly}
          >
            ★ Favorites
          </button>
          {query.trim() !== '' && (
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setQuery('')}>
              Clear
            </button>
          )}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="empty card">
          <h2>{phrases.length === 0 ? 'No phrases yet' : 'No phrases match this search'}</h2>
          <p className="muted">
            {phrases.length === 0
              ? 'Add a phrase above, like “Alstublieft” or “Ik weet het niet”. Add a note to say when you use it.'
              : 'Try another search, or clear it.'}
          </p>
        </div>
      ) : (
        <div className="word-list">
          {filtered.map((phrase) => (
            <WordRow
              key={phrase.id}
              word={phrase}
              rate={rate}
              search={query}
              readOnly={readOnly}
              onEdit={onEdit}
              onDelete={onDelete}
              onToggleFavorite={onToggleFavorite}
              onToggleStatus={onToggleStatus}
              onSetExample={onSetExample}
            />
          ))}
        </div>
      )}
    </div>
  )
}

import { useMemo, useRef, useState } from 'react'
import type { Category, LearningStatus, PartOfSpeech, Word } from '../types'
import { CATEGORIES, PARTS_OF_SPEECH } from '../types'
import WordRow from '../components/WordRow'
import { isDue } from '../lib/srs'
import { lookUpWord } from '../lib/lookup'

type Sort = 'newest' | 'oldest' | 'alpha'

interface Props {
  words: Word[]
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

export default function WordsPage({
  words,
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
  const [pos, setPos] = useState<PartOfSpeech | 'all'>('all')
  const [category, setCategory] = useState<Category | 'all'>('all')
  const [status, setStatus] = useState<LearningStatus | 'all'>('all')
  const [favoritesOnly, setFavoritesOnly] = useState(false)
  const [dueOnly, setDueOnly] = useState(false)
  const [sort, setSort] = useState<Sort>('newest')

  const [quickDutch, setQuickDutch] = useState('')
  const [quickEnglish, setQuickEnglish] = useState('')
  const [quickError, setQuickError] = useState('')
  const [lookupNote, setLookupNote] = useState('')
  const dutchRef = useRef<HTMLInputElement>(null)
  const lastLookupWord = useRef('')

  /** Fill the meaning automatically when the user leaves the word field. */
  const autoFillMeaning = async () => {
    const word = quickDutch.trim()
    if (!autoLookup || quickEnglish.trim() || word.length < 2) return
    if (lastLookupWord.current === word.toLowerCase()) return
    lastLookupWord.current = word.toLowerCase()
    setLookupNote('Looking up the meaning…')
    try {
      const result = await lookUpWord(word)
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
      setQuickError('The Dutch word and the English meaning are both required.')
      return
    }
    if (dutch.length > 120 || english.length > 200) {
      setQuickError('The word or meaning is too long.')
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
    const list = words.filter((word) => {
      if (word.kind === 'phrase') return false
      if (q) {
        const haystack = [
          word.dutch,
          word.english,
          word.arabic,
          word.example,
          word.exampleTranslation,
          word.notes,
        ]
          .join(' ')
          .toLowerCase()
        if (!haystack.includes(q)) return false
      }
      if (pos !== 'all' && word.pos !== pos) return false
      if (category !== 'all' && word.category !== category) return false
      if (status !== 'all' && word.status !== status) return false
      if (favoritesOnly && !word.favorite) return false
      if (dueOnly && !isDue(word.srs)) return false
      return true
    })

    return list.sort((a, b) => {
      if (sort === 'newest') return b.createdAt - a.createdAt
      if (sort === 'oldest') return a.createdAt - b.createdAt
      return a.dutch.localeCompare(b.dutch, 'nl', { sensitivity: 'base' })
    })
  }, [words, query, pos, category, status, favoritesOnly, dueOnly, sort])

  const filtersActive =
    pos !== 'all' || category !== 'all' || status !== 'all' || favoritesOnly || dueOnly || query.trim() !== ''

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <h1>Words</h1>
          <p className="muted">
            {words.filter((word) => word.kind !== 'phrase').length} saved · {filtered.length} shown
          </p>
        </div>
        {!readOnly && (
          <button className="btn btn-primary" onClick={onOpenForm}>
            + Add word
          </button>
        )}
      </header>

      {!readOnly && (
      <section className="card quick-add">
        <div className="card-head">
          <h2>Quick add</h2>
          <span className="muted tiny">Only two fields. Complete the details later.</span>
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
            placeholder="Dutch word"
            aria-label="Dutch word"
            maxLength={120}
          />
          <input
            className="input"
            value={quickEnglish}
            onChange={(e) => setQuickEnglish(e.target.value)}
            placeholder="English meaning"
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
          Tip: type the word and press Tab. The meaning fills in automatically when the online look-up
          works. Use <strong>Add word</strong> for examples, notes and grammar.
        </p>
      </section>
      )}

      <div className="toolbar">
        <input
          className="input search"
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search Dutch, English, Arabic or examples…"
          aria-label="Search words"
        />
        <div className="filters">
          <select
            className="input input-sm"
            value={pos}
            onChange={(e) => setPos(e.target.value as PartOfSpeech | 'all')}
            aria-label="Filter by part of speech"
          >
            <option value="all">All parts of speech</option>
            {PARTS_OF_SPEECH.map((value) => (
              <option key={value} value={value}>
                {value}
              </option>
            ))}
          </select>

          <select
            className="input input-sm"
            value={category}
            onChange={(e) => setCategory(e.target.value as Category | 'all')}
            aria-label="Filter by category"
          >
            <option value="all">All categories</option>
            {CATEGORIES.map((value) => (
              <option key={value} value={value}>
                {value}
              </option>
            ))}
          </select>

          <select
            className="input input-sm"
            value={status}
            onChange={(e) => setStatus(e.target.value as LearningStatus | 'all')}
            aria-label="Filter by learning status"
          >
            <option value="all">All statuses</option>
            <option value="learning">Still learning</option>
            <option value="learned">Learned</option>
          </select>

          <select
            className="input input-sm"
            value={sort}
            onChange={(e) => setSort(e.target.value as Sort)}
            aria-label="Sort words"
          >
            <option value="newest">Newest first</option>
            <option value="oldest">Oldest first</option>
            <option value="alpha">A–Z</option>
          </select>

          <button
            type="button"
            className={`chip-toggle${favoritesOnly ? ' is-on' : ''}`}
            onClick={() => setFavoritesOnly((value) => !value)}
            aria-pressed={favoritesOnly}
          >
            ★ Favorites
          </button>
          <button
            type="button"
            className={`chip-toggle${dueOnly ? ' is-on' : ''}`}
            onClick={() => setDueOnly((value) => !value)}
            aria-pressed={dueOnly}
          >
            Due now
          </button>
          {filtersActive && (
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => {
                setQuery('')
                setPos('all')
                setCategory('all')
                setStatus('all')
                setFavoritesOnly(false)
                setDueOnly(false)
              }}
            >
              Clear
            </button>
          )}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="empty card">
          <h2>{words.length === 0 ? 'Your notebook is empty' : 'No words match these filters'}</h2>
          <p className="muted">
            {words.length === 0
              ? 'Add a Dutch word above. You can add examples, pronunciation practice and notes later.'
              : 'Try another search, or clear the filters.'}
          </p>
        </div>
      ) : (
        <div className="word-list">
          {filtered.map((word) => (
            <WordRow
              key={word.id}
              word={word}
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


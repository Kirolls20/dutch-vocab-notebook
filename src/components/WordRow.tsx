import { useState } from 'react'
import type { Word } from '../types'
import SpeakButton from './SpeakButton'
import ExampleFinder from './ExampleFinder'
import { splitHighlight } from '../lib/text'
import { formatRelativeDue } from '../lib/date'
import { cn } from '../lib/text'

interface Props {
  word: Word
  rate: number
  search?: string
  readOnly?: boolean
  onEdit: (word: Word) => void
  onDelete: (word: Word) => void
  onToggleFavorite: (word: Word) => void
  onToggleStatus: (word: Word) => void
  onSetExample: (id: string, example: string, translation: string) => void
}

export default function WordRow({
  word,
  rate,
  search,
  readOnly = false,
  onEdit,
  onDelete,
  onToggleFavorite,
  onToggleStatus,
  onSetExample,
}: Props) {
  const [open, setOpen] = useState(false)
  const segments = splitHighlight(word.example, word.dutch)
  const searchMatch =
    search && search.trim()
      ? splitHighlight(word.dutch, search) // reuse highlighter to mark the search hit
      : null

  return (
    <article className={cn('word', open && 'is-open')}>
      <div className="word-head">
        {!readOnly && (
          <button
            className="star-btn"
            onClick={() => onToggleFavorite(word)}
            aria-label={word.favorite ? 'Remove from favorites' : 'Add to favorites'}
            aria-pressed={word.favorite}
            title={word.favorite ? 'Remove from favorites' : 'Add to favorites'}
          >
            {word.favorite ? '★' : '☆'}
          </button>
        )}

        <div className="word-title">
          <div className="word-dutch-line">
            <span className="word-dutch">
              {searchMatch
                ? searchMatch.map((part, i) => (part.match ? <mark key={i}>{part.text}</mark> : part.text))
                : word.dutch}
            </span>
            <SpeakButton text={word.dutch} rate={rate} compact />
          </div>
          <span className="word-english">
            {word.english}
            {word.arabic && <span className="word-arabic"> · {word.arabic}</span>}
          </span>
          {word.soundHint && <span className="word-hint">{word.soundHint}</span>}
          <div className="chips">
            {word.kind !== 'phrase' && <span className="chip">{word.pos}</span>}
            <span className="chip">{word.category}</span>
            <span className={cn('chip', word.status === 'learned' ? 'chip-good' : 'chip-warn')}>
              {word.status === 'learned' ? 'Learned' : 'Learning'}
            </span>
            <span className="chip chip-quiet">{formatRelativeDue(word.srs.due)}</span>
          </div>
        </div>

        <button
          className="btn btn-ghost btn-sm word-toggle"
          onClick={() => setOpen((value) => !value)}
          aria-expanded={open}
        >
          {open ? 'Close' : 'Details'}
        </button>
      </div>

      {open && (
        <div className="word-body">
          {(word.plural || word.pastTense || word.pastParticiple) && (
            <dl className="details">
              {word.plural && (
                <>
                  <dt>Plural</dt>
                  <dd>{word.plural}</dd>
                </>
              )}
              {word.pastTense && (
                <>
                  <dt>Past tense</dt>
                  <dd>{word.pastTense}</dd>
                </>
              )}
              {word.pastParticiple && (
                <>
                  <dt>Past participle</dt>
                  <dd>{word.pastParticiple}</dd>
                </>
              )}
            </dl>
          )}

          {word.example ? (
            <div className="example">
              <div className="example-line">
                <p className="example-nl">
                  {segments.map((part, i) =>
                    part.match ? <mark key={i}>{part.text}</mark> : <span key={i}>{part.text}</span>,
                  )}
                </p>
                <SpeakButton text={word.example} rate={rate} compact label="Play sentence" />
              </div>
              {word.exampleTranslation && <p className="example-en">{word.exampleTranslation}</p>}
            </div>
          ) : readOnly ? null : (
            <ExampleFinder
              word={word}
              rate={rate}
              onApply={(example, translation) => onSetExample(word.id, example, translation)}
            />
          )}

          {word.notes && (
            <div className="notes">
              <h3>Notes</h3>
              <p>{word.notes}</p>
            </div>
          )}

          {!readOnly && (
            <div className="word-actions">
              <button className="btn btn-sm" onClick={() => onToggleStatus(word)}>
                {word.status === 'learned' ? 'Mark as learning' : 'Mark as learned'}
              </button>
              <button className="btn btn-sm" onClick={() => onEdit(word)}>
                Edit
              </button>
              <button
                className="btn btn-sm btn-danger-ghost"
                onClick={() => {
                  if (window.confirm(`Delete “${word.dutch}”? This cannot be undone.`)) onDelete(word)
                }}
              >
                Delete
              </button>
            </div>
          )}
        </div>
      )}
    </article>
  )
}

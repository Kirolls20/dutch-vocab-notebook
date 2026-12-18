import { useEffect, useState } from 'react'
import type { Grade, Word } from '../types'
import { GRADE_LABELS, isDue } from '../lib/srs'
import { splitHighlight } from '../lib/text'
import SpeakButton from '../components/SpeakButton'
import ExampleFinder from '../components/ExampleFinder'

interface Props {
  words: Word[]
  rate: number
  onGrade: (id: string, grade: Grade) => void
  onSetExample: (id: string, example: string, translation: string) => void
}

type Mode = 'due' | 'all'

const GRADES: Grade[] = ['again', 'hard', 'good', 'easy']
const KEYS: Record<Grade, string> = { again: '1', hard: '2', good: '3', easy: '4' }

function buildQueue(words: Word[], mode: Mode): string[] {
  const list = mode === 'all' ? [...words] : words.filter((w) => isDue(w.srs))
  return list.sort((a, b) => a.srs.due - b.srs.due).map((w) => w.id)
}

export default function ReviewPage({ words, rate, onGrade, onSetExample }: Props) {
  const [mode, setMode] = useState<Mode>('due')
  const [queue, setQueue] = useState<string[]>(() => buildQueue(words, 'due'))
  const [index, setIndex] = useState(0)
  const [revealed, setRevealed] = useState(false)
  const [reviewed, setReviewed] = useState(0)

  const dueTotal = words.filter((w) => isDue(w.srs)).length
  const currentId = queue[index]
  const current = currentId ? words.find((w) => w.id === currentId) : undefined
  const finished = !current

  const start = (nextMode: Mode) => {
    setMode(nextMode)
    setQueue(buildQueue(words, nextMode))
    setIndex(0)
    setRevealed(false)
    setReviewed(0)
  }

  const grade = (value: Grade) => {
    if (!current) return
    onGrade(current.id, value)
    setReviewed((count) => count + 1)
    setRevealed(false)
    if (value === 'again') {
      setQueue((q) => [...q, current.id])
    }
    setIndex((i) => i + 1)
  }

  const skip = () => {
    if (!current) return
    setQueue((q) => [...q.slice(0, index), ...q.slice(index + 1), current.id])
    setRevealed(false)
  }

  // Keyboard shortcuts: Space or Enter shows the answer, 1-4 grades the card.
  useEffect(() => {
    if (finished) return
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null
      if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return
      if (!revealed && (event.key === ' ' || event.key === 'Enter')) {
        event.preventDefault()
        setRevealed(true)
        return
      }
      if (revealed) {
        const value = GRADES.find((gradeValue) => KEYS[gradeValue] === event.key)
        if (value) {
          event.preventDefault()
          grade(value)
        }
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  if (words.length === 0) {
    return (
      <div className="page">
        <header className="page-head">
          <h1>Review</h1>
        </header>
        <div className="empty card">
          <h2>No cards yet</h2>
          <p className="muted">Add words first. Then come back to practice with flashcards.</p>
        </div>
      </div>
    )
  }

  return (
    <div className="page review-page">
      <header className="page-head">
        <div>
          <h1>Review</h1>
          <p className="muted">
            {finished
              ? `${reviewed} reviewed this session`
              : mode === 'due'
                ? `${dueTotal} due now · ${Math.max(0, queue.length - index)} left`
                : `Practice all words · ${Math.max(0, queue.length - index)} left`}
            {!finished && reviewed > 0 ? ` · ${reviewed} reviewed` : ''}
          </p>
        </div>
        <div className="row gap-sm">
          <button
            className={`chip-toggle${mode === 'due' ? ' is-on' : ''}`}
            onClick={() => start('due')}
          >
            Due cards
          </button>
          <button
            className={`chip-toggle${mode === 'all' ? ' is-on' : ''}`}
            onClick={() => start('all')}
          >
            Practice all
          </button>
        </div>
      </header>

      {finished ? (
        <div className="empty card">
          <h2>{reviewed > 0 ? 'Review complete' : 'Nothing due right now'}</h2>
          <p className="muted">
            {reviewed > 0
              ? `You reviewed ${reviewed} card${reviewed === 1 ? '' : 's'}. New reviews arrive on the schedule.`
              : 'All cards are scheduled for later. You can still practice every word.'}
          </p>
          <div className="row gap-sm center wrap">
            <button className="btn btn-primary" onClick={() => start(mode)}>
              Review again
            </button>
            <button className="btn btn-ghost" onClick={() => start('all')}>
              Practice all words
            </button>
          </div>
        </div>
      ) : (
        <>
          <div className="progress slim">
            <div
              className="progress-fill"
              style={{ width: `${Math.min(100, (index / Math.max(1, queue.length)) * 100)}%` }}
            />
          </div>

          <div className="flashcard card">
            <div className="flashcard-top">
              <span className="chip">{current.pos}</span>
              <span className="chip">{current.category}</span>
              {current.favorite && <span className="chip chip-star">★ Favorite</span>}
              <span className="muted tiny">
                Card {index + 1} of {queue.length}
              </span>
            </div>

            <div className="flashcard-front">
              <p className="flashcard-word">{current.dutch}</p>
              {current.soundHint && <p className="flashcard-hint">{current.soundHint}</p>}
              <div className="row gap-sm center wrap">
                <SpeakButton text={current.dutch} rate={rate} label="Listen" />
                {!revealed && (
                  <button className="btn btn-ghost btn-sm" onClick={skip}>
                    Skip
                  </button>
                )}
              </div>
            </div>

            {revealed ? (
              <div className="flashcard-back">
                <p className="flashcard-meaning">{current.english}</p>
                {current.arabic && <p className="flashcard-arabic">{current.arabic}</p>}

                {(current.plural || current.pastTense || current.pastParticiple) && (
                  <p className="muted small">
                    {current.plural && <>Plural: {current.plural}. </>}
                    {current.pastTense && <>Past: {current.pastTense}. </>}
                    {current.pastParticiple && <>Participle: {current.pastParticiple}.</>}
                  </p>
                )}

                {current.example ? (
                  <div className="example">
                    <div className="example-line">
                      <p className="example-nl">
                        {splitHighlight(current.example, current.dutch).map((part, i) =>
                          part.match ? <mark key={i}>{part.text}</mark> : <span key={i}>{part.text}</span>,
                        )}
                      </p>
                      <SpeakButton text={current.example} rate={rate} compact label="Play sentence" />
                    </div>
                    {current.exampleTranslation && (
                      <p className="example-en">{current.exampleTranslation}</p>
                    )}
                  </div>
                ) : (
                  <ExampleFinder
                    word={current}
                    rate={rate}
                    onApply={(example, translation) =>
                      onSetExample(current.id, example, translation)
                    }
                  />
                )}

                {current.notes && <p className="notes-inline">{current.notes}</p>}

                <div className="grade-row">
                  {GRADES.map((value) => (
                    <button
                      key={value}
                      className={`btn grade grade-${value}`}
                      onClick={() => grade(value)}
                    >
                      {GRADE_LABELS[value]}
                      <kbd>{KEYS[value]}</kbd>
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <button className="btn btn-primary show-answer" onClick={() => setRevealed(true)}>
                Show answer
              </button>
            )}
          </div>

          <p className="muted tiny center">
            Keys: Space or Enter shows the answer. 1–4 grades the card. Again brings the card back
            in this session.
          </p>
        </>
      )}
    </div>
  )
}

import { useRef, useState } from 'react'
import { CATEGORIES, PARTS_OF_SPEECH } from '../types'
import type { Kind, Word, WordInput } from '../types'
import { lookUpWord, type LookupExample } from '../lib/lookup'
import SpeakButton from './SpeakButton'

interface Props {
  initial?: Word | null
  submitLabel: string
  rate: number
  autoLookup: boolean
  defaultKind?: Kind
  onSubmit: (values: WordInput) => void
  onCancel: () => void
}

type SuggestState =
  | { status: 'idle' }
  | { status: 'loading' }
  | {
      status: 'done'
      translation: string
      examples: LookupExample[]
      filled: boolean
    }
  | { status: 'error'; message: string }

const EMPTY: WordInput = {
  kind: 'word',
  dutch: '',
  english: '',
  arabic: '',
  soundHint: '',
  pos: 'other',
  plural: '',
  pastTense: '',
  pastParticiple: '',
  example: '',
  exampleTranslation: '',
  notes: '',
  category: 'General Vocabulary',
}

function toInput(word?: Word | null): WordInput {
  if (!word) return { ...EMPTY }
  return {
    kind: word.kind ?? 'word',
    dutch: word.dutch,
    english: word.english,
    arabic: word.arabic,
    soundHint: word.soundHint ?? '',
    pos: word.pos,
    plural: word.plural,
    pastTense: word.pastTense,
    pastParticiple: word.pastParticiple,
    example: word.example,
    exampleTranslation: word.exampleTranslation,
    notes: word.notes,
    category: word.category,
  }
}

export default function WordForm({
  initial,
  submitLabel,
  rate,
  autoLookup,
  defaultKind = 'word',
  onSubmit,
  onCancel,
}: Props) {
  const [values, setValues] = useState<WordInput>(() => {
    const base = toInput(initial)
    if (initial) return base
    return {
      ...base,
      kind: defaultKind,
      pos: defaultKind === 'phrase' ? 'phrase' : base.pos,
      category: defaultKind === 'phrase' ? 'Conversations' : base.category,
    }
  })
  const isPhrase = values.kind === 'phrase'
  const [errors, setErrors] = useState<{ dutch?: string; english?: string }>({})
  const [suggest, setSuggest] = useState<SuggestState>({ status: 'idle' })
  const lastWord = useRef('')

  const set = <K extends keyof WordInput>(key: K, value: WordInput[K]) =>
    setValues((current) => ({ ...current, [key]: value }))

  const runLookup = async (rawWord: string, force = false) => {
    const word = rawWord.trim()
    if (word.length < 2) return
    if (!force && lastWord.current === word.toLowerCase()) return
    lastWord.current = word.toLowerCase()
    setSuggest({ status: 'loading' })

    try {
      const result = await lookUpWord(word)
      const shouldFill = !values.english.trim()
      if (shouldFill) {
        setValues((current) =>
          current.english.trim() || current.dutch.trim().toLowerCase() !== result.word.trim().toLowerCase()
            ? current
            : { ...current, english: result.translation },
        )
      }
      setSuggest({
        status: 'done',
        translation: result.translation,
        examples: result.examples,
        filled: shouldFill,
      })
    } catch (error) {
      setSuggest({
        status: 'error',
        message: error instanceof Error ? error.message : 'Look-up is not available right now.',
      })
    }
  }

  const submit = (event: React.FormEvent) => {
    event.preventDefault()
    const dutch = values.dutch.trim()
    const english = values.english.trim()
    const nextErrors: typeof errors = {}
    if (!dutch) nextErrors.dutch = 'Add the Dutch word.'
    else if (dutch.length > 120) nextErrors.dutch = 'Maximum 120 characters.'
    if (!english) nextErrors.english = 'Add the English meaning.'
    else if (english.length > 200) nextErrors.english = 'Maximum 200 characters.'
    setErrors(nextErrors)
    if (Object.keys(nextErrors).length > 0) return

    onSubmit({
      ...values,
      kind: isPhrase ? 'phrase' : 'word',
      pos: isPhrase ? 'phrase' : values.pos,
      dutch,
      english,
      arabic: values.arabic.trim(),
      soundHint: values.soundHint.trim(),
      plural: values.plural.trim(),
      pastTense: values.pastTense.trim(),
      pastParticiple: values.pastParticiple.trim(),
      example: values.example.trim(),
      exampleTranslation: values.exampleTranslation.trim(),
      notes: values.notes.trim(),
    })
  }

  return (
    <form className="word-form" onSubmit={submit} noValidate>
      <div className="field">
        <label htmlFor="f-dutch">
          {isPhrase ? 'Dutch phrase' : 'Dutch word'} <span className="req">*</span>
        </label>
        <div className="field-with-audio">
          <input
            id="f-dutch"
            className="input"
            value={values.dutch}
            onChange={(e) => set('dutch', e.target.value)}
            onBlur={() => {
              if (autoLookup) void runLookup(values.dutch)
            }}
            placeholder={isPhrase ? 'Hoe gaat het met je?' : 'gezellig'}
            autoFocus
            maxLength={120}
          />
          {values.dutch.trim() && <SpeakButton text={values.dutch} rate={rate} compact />}
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => void runLookup(values.dutch, true)}
            disabled={values.dutch.trim().length < 2}
          >
            Look up
          </button>
        </div>
        {errors.dutch && <p className="error">{errors.dutch}</p>}

        {suggest.status !== 'idle' && (
          <div className="suggest" aria-live="polite">
            {suggest.status === 'loading' && (
              <p className="muted tiny">Looking up the meaning and example sentences…</p>
            )}

            {suggest.status === 'error' && (
              <p className="muted tiny">
                {suggest.message}{' '}
                <button
                  type="button"
                  className="link-btn"
                  onClick={() => void runLookup(values.dutch, true)}
                >
                  Try again
                </button>
              </p>
            )}

            {suggest.status === 'done' && (
              <>
                <p className="suggest-meaning">
                  <span className="muted tiny">Meaning</span>{' '}
                  <strong>{suggest.translation}</strong>
                  {suggest.filled && <span className="muted tiny"> · filled in above</span>}
                </p>

                {suggest.examples.length > 0 ? (
                  <ul className="suggest-list">
                    {suggest.examples.map((example) => (
                      <li key={example.dutch} className="suggest-item">
                        <div>
                          <p className="suggest-nl">{example.dutch}</p>
                          <p className="muted tiny">{example.english}</p>
                        </div>
                        <button
                          type="button"
                          className="btn btn-sm"
                          onClick={() =>
                            setValues((current) => ({
                              ...current,
                              example: example.dutch,
                              exampleTranslation: example.english,
                            }))
                          }
                        >
                          Use
                        </button>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="muted tiny">No example sentences found for this word.</p>
                )}

                <p className="muted tiny">Sources: MyMemory and Tatoeba. Check the result before you save.</p>
              </>
            )}
          </div>
        )}
      </div>

      <div className="form-grid">
        <div className="field">
          <label htmlFor="f-english">
            English meaning <span className="req">*</span>
          </label>
          <input
            id="f-english"
            className="input"
            value={values.english}
            onChange={(e) => set('english', e.target.value)}
            placeholder={isPhrase ? 'How are you?' : 'cozy, pleasant'}
            maxLength={200}
          />
          {errors.english && <p className="error">{errors.english}</p>}
        </div>

        <div className="field">
          <label htmlFor="f-arabic">Arabic meaning (optional)</label>
          <input
            id="f-arabic"
            className="input"
            dir="rtl"
            value={values.arabic}
            onChange={(e) => set('arabic', e.target.value)}
            placeholder="دافئ، مريح"
            maxLength={200}
          />
        </div>
      </div>

      <div className="field sound-hint-field">
        <label htmlFor="f-sound">Sound hint (optional)</label>
        <input
          id="f-sound"
          className="input"
          value={values.soundHint}
          onChange={(e) => set('soundHint', e.target.value)}
          placeholder={isPhrase ? 'AHL-stoo-BLEEFT' : 'KHOO-duh-MOR-khuh'}
          maxLength={80}
        />
        <p className="muted tiny">Write how the word sounds to you, with your own letters.</p>
      </div>

      <div className="form-grid">
        {!isPhrase && (
          <div className="field">
            <label htmlFor="f-pos">Part of speech</label>
            <select
              id="f-pos"
              className="input"
              value={values.pos}
              onChange={(e) => set('pos', e.target.value as WordInput['pos'])}
            >
              {PARTS_OF_SPEECH.map((pos) => (
                <option key={pos} value={pos}>
                  {pos}
                </option>
              ))}
            </select>
          </div>
        )}

        <div className="field">
          <label htmlFor="f-category">Category</label>
          <select
            id="f-category"
            className="input"
            value={values.category}
            onChange={(e) => set('category', e.target.value as WordInput['category'])}
          >
            {CATEGORIES.map((category) => (
              <option key={category} value={category}>
                {category}
              </option>
            ))}
          </select>
        </div>
      </div>

      {!isPhrase && values.pos === 'noun' && (
        <div className="field">
          <label htmlFor="f-plural">Plural form</label>
          <input
            id="f-plural"
            className="input"
            value={values.plural}
            onChange={(e) => set('plural', e.target.value)}
            placeholder="de huizen"
            maxLength={120}
          />
        </div>
      )}

      {!isPhrase && values.pos === 'verb' && (
        <div className="form-grid">
          <div className="field">
            <label htmlFor="f-past">Past tense</label>
            <input
              id="f-past"
              className="input"
              value={values.pastTense}
              onChange={(e) => set('pastTense', e.target.value)}
              placeholder="ik woonde"
              maxLength={120}
            />
          </div>
          <div className="field">
            <label htmlFor="f-participle">Past participle</label>
            <input
              id="f-participle"
              className="input"
              value={values.pastParticiple}
              onChange={(e) => set('pastParticiple', e.target.value)}
              placeholder="gewoond"
              maxLength={120}
            />
          </div>
        </div>
      )}

      <div className="field">
        <label htmlFor="f-example">Example sentence (Dutch)</label>
        <div className="field-with-audio">
          <input
            id="f-example"
            className="input"
            value={values.example}
            onChange={(e) => set('example', e.target.value)}
            placeholder={
              isPhrase
                ? 'Gebruik je dit ook bij collega’s?'
                : 'Het was een gezellige avond met mijn vrienden.'
            }
            maxLength={400}
          />
          {values.example.trim() && <SpeakButton text={values.example} rate={rate} compact />}
        </div>
      </div>

      <div className="field">
        <label htmlFor="f-example-translation">Example translation</label>
        <input
          id="f-example-translation"
          className="input"
          value={values.exampleTranslation}
          onChange={(e) => set('exampleTranslation', e.target.value)}
          placeholder={
            isPhrase ? 'Do you also use this with colleagues?' : 'It was a cozy evening with my friends.'
          }
          maxLength={400}
        />
      </div>

      <div className="field">
        <label htmlFor="f-notes">Notes (usage, grammar, common mistakes)</label>
        <textarea
          id="f-notes"
          className="input textarea"
          rows={3}
          value={values.notes}
          onChange={(e) => set('notes', e.target.value)}
          placeholder={
            isPhrase
              ? 'Polite form. Use it with strangers and in shops.'
              : 'Used for both places and moments. Not used for people.'
          }
          maxLength={2000}
        />
      </div>

      <div className="form-actions">
        <button type="button" className="btn btn-ghost" onClick={onCancel}>
          Cancel
        </button>
        <button type="submit" className="btn btn-primary">
          {submitLabel}
        </button>
      </div>
    </form>
  )
}

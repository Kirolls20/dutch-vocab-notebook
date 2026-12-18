import { useState } from 'react'
import type { Word } from '../types'
import { lookUpWord, type LookupExample } from '../lib/lookup'
import SpeakButton from './SpeakButton'

interface Props {
  word: Word
  rate: number
  onApply: (example: string, translation: string) => void
}

type State =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'done'; examples: LookupExample[] }
  | { status: 'error'; message: string }

/** Finds Dutch example sentences online and saves the one the user picks. */
export default function ExampleFinder({ word, rate, onApply }: Props) {
  const [state, setState] = useState<State>({ status: 'idle' })
  const [saved, setSaved] = useState<string | null>(null)

  const find = async () => {
    setState({ status: 'loading' })
    try {
      const result = await lookUpWord(word.dutch)
      setState({ status: 'done', examples: result.examples })
    } catch (error) {
      setState({
        status: 'error',
        message: error instanceof Error ? error.message : 'Look-up is not available right now.',
      })
    }
  }

  const apply = (example: LookupExample) => {
    onApply(example.dutch, example.english)
    setSaved(example.dutch)
  }

  if (state.status === 'idle') {
    return (
      <div className="example-finder">
        <p className="muted small">No example sentence yet.</p>
        <div className="row gap-sm wrap">
          <button className="btn btn-sm" onClick={() => void find()}>
            Find examples
          </button>
          <span className="muted tiny">Free look-up on Tatoeba</span>
        </div>
      </div>
    )
  }

  return (
    <div className="example-finder">
      {state.status === 'loading' && <p className="muted small">Looking for example sentences…</p>}

      {state.status === 'error' && (
        <div>
          <p className="muted small">{state.message}</p>
          <button className="btn btn-sm mt-sm" onClick={() => void find()}>
            Try again
          </button>
        </div>
      )}

      {state.status === 'done' && (
        <>
          {state.examples.length === 0 ? (
            <div>
              <p className="muted small">No example sentence found for “{word.dutch}”.</p>
              <button className="btn btn-sm mt-sm" onClick={() => void find()}>
                Try again
              </button>
            </div>
          ) : (
            <ul className="suggest-list">
              {state.examples.map((example) => (
                <li key={example.dutch} className="suggest-item">
                  <div>
                    <p className="suggest-nl">{example.dutch}</p>
                    <p className="muted tiny">{example.english}</p>
                  </div>
                  <div className="row gap-sm">
                    <SpeakButton text={example.dutch} rate={rate} compact />
                    <button
                      className="btn btn-sm"
                      onClick={() => apply(example)}
                      disabled={saved === example.dutch}
                    >
                      {saved === example.dutch ? 'Saved' : 'Save'}
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
          <p className="muted tiny">Check the sentence before you save it.</p>
        </>
      )}
    </div>
  )
}

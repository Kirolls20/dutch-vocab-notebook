import { useEffect, useState } from 'react'
import { speakDutch, stopSpeaking } from '../lib/speech'
import { cn } from '../lib/text'

interface Props {
  text: string
  rate?: number
  label?: string
  compact?: boolean
  className?: string
}

/** Play button for Dutch audio. It can always be replayed. */
export default function SpeakButton({ text, rate = 0.9, label, compact, className }: Props) {
  const [playing, setPlaying] = useState(false)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    return () => stopSpeaking()
  }, [])

  useEffect(() => {
    if (!failed) return
    const timer = window.setTimeout(() => setFailed(false), 4000)
    return () => window.clearTimeout(timer)
  }, [failed])

  const canPlay = text.trim().length > 0

  const handleClick = async (event: React.MouseEvent) => {
    event.stopPropagation()
    if (!canPlay) return
    if (playing) {
      stopSpeaking()
      setPlaying(false)
      return
    }
    setFailed(false)
    setPlaying(true)
    const result = await speakDutch(text, rate)
    setPlaying(false)
    if (!result.ok) setFailed(true)
  }

  return (
    <button
      type="button"
      className={cn(
        'speak-btn',
        compact && 'speak-btn-compact',
        playing && 'is-playing',
        failed && 'is-failed',
        className,
      )}
      onClick={handleClick}
      disabled={!canPlay}
      aria-label={label ?? `Play pronunciation: ${text}`}
      title={
        failed
          ? 'Audio is not available. Add a Dutch system voice, or set up the online voice in .env (see .env.example).'
          : (label ?? 'Play Dutch pronunciation')
      }
    >
      {playing ? (
        <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
          <rect x="6" y="6" width="12" height="12" rx="2" fill="currentColor" />
        </svg>
      ) : (
        <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
          <path
            d="M4 9.5v5a1 1 0 0 0 1 1h3l4 3.5a.6.6 0 0 0 1-.46V5.46a.6.6 0 0 0-1-.46L8 8.5H5a1 1 0 0 0-1 1Z"
            fill="currentColor"
          />
          <path
            d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
        </svg>
      )}
      <span className="speak-label">
        {playing ? 'Playing…' : failed ? 'No audio' : (label ?? 'Listen')}
      </span>
    </button>
  )
}

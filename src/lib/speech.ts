/**
 * Dutch text-to-speech.
 *
 * 1. First choice: a Dutch system voice (nl-NL preferred) from the Web Speech API.
 * 2. Fallback: /api/tts, a server endpoint backed by Azure Speech that returns
 *    Dutch MP3 audio. The app uses it when the browser has no Dutch voice.
 */

let cachedVoices: SpeechSynthesisVoice[] = []
let currentAudio: HTMLAudioElement | null = null

function synth(): SpeechSynthesis | null {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return null
  return window.speechSynthesis
}

function loadVoices(): SpeechSynthesisVoice[] {
  const s = synth()
  if (!s) return []
  cachedVoices = s.getVoices()
  return cachedVoices
}

export function isSpeechSupported(): boolean {
  return synth() !== null
}

/** React when the browser finishes loading its voice list. */
export function onVoicesChanged(callback: () => void): () => void {
  const s = synth()
  if (!s) return () => {}
  loadVoices()
  const handler = () => {
    loadVoices()
    callback()
  }
  s.addEventListener('voiceschanged', handler)
  return () => s.removeEventListener('voiceschanged', handler)
}

/** Names of voices that usually sound natural. */
const PREFERRED = ['fenna', 'colette', 'maarten', 'google nederlands', 'microsoft', 'siri']

function scoreVoice(voice: SpeechSynthesisVoice): number {
  const lang = voice.lang.toLowerCase().replace('_', '-')
  if (!lang.startsWith('nl')) return -1
  let score = 0
  if (lang === 'nl-nl') score += 20
  const name = voice.name.toLowerCase()
  if (PREFERRED.some((part) => name.includes(part))) score += 10
  if (voice.localService) score += 3
  return score
}

export function getDutchVoices(): SpeechSynthesisVoice[] {
  return loadVoices()
    .filter((voice) => voice.lang.toLowerCase().startsWith('nl'))
    .sort((a, b) => scoreVoice(b) - scoreVoice(a))
}

export function getDutchVoice(): SpeechSynthesisVoice | null {
  return getDutchVoices()[0] ?? null
}

export function stopSpeaking(): void {
  synth()?.cancel()
  if (currentAudio) {
    currentAudio.pause()
    currentAudio = null
  }
}

function speakWithSystemVoice(
  text: string,
  rate: number,
  voice: SpeechSynthesisVoice,
): Promise<boolean> {
  const s = synth()
  if (!s) return Promise.resolve(false)

  return new Promise((resolve) => {
    let finished = false
    const done = (ok: boolean) => {
      if (finished) return
      finished = true
      resolve(ok)
    }

    s.cancel()
    const utterance = new SpeechSynthesisUtterance(text)
    utterance.voice = voice
    utterance.lang = voice.lang
    utterance.rate = Math.min(1.5, Math.max(0.5, rate))
    utterance.pitch = 1
    utterance.onend = () => done(true)
    utterance.onerror = () => done(false)

    // A short delay after cancel avoids a Chrome bug that can block playback.
    window.setTimeout(() => s.speak(utterance), 50)
  })
}

function playServerAudio(text: string, rate: number): Promise<boolean> {
  return new Promise((resolve) => {
    const url =
      `${import.meta.env.BASE_URL}api/tts?rate=${encodeURIComponent(String(rate))}` +
      `&text=${encodeURIComponent(text)}`
    const audio = new Audio(url)
    currentAudio = audio
    audio.preload = 'auto'

    let finished = false
    const done = (ok: boolean) => {
      if (finished) return
      finished = true
      if (currentAudio === audio) currentAudio = null
      resolve(ok)
    }

    audio.onended = () => done(true)
    audio.onerror = () => done(false)
    audio.onplay = () => {}
    audio.play().catch(() => {
      // Autoplay can be blocked if the gesture is not trusted; the retry below is
      // harmless because the call itself came from a click.
      done(false)
    })
  })
}

export interface SpeakResult {
  ok: boolean
  source: 'voice' | 'online' | 'none'
}

/** Speak Dutch text. Prefers a local Dutch voice, then the online audio endpoint. */
export async function speakDutch(text: string, rate = 0.9): Promise<SpeakResult> {
  const clean = text.trim()
  if (!clean) return { ok: false, source: 'none' }

  stopSpeaking()

  const voice = getDutchVoice()
  if (voice) {
    const ok = await speakWithSystemVoice(clean, rate, voice)
    if (ok) return { ok: true, source: 'voice' }
  }

  const online = await playServerAudio(clean, rate)
  return { ok: online, source: online ? 'online' : 'none' }
}

export type OnlineVoiceStatus = 'checking' | 'on' | 'off'

/** Ask the server whether the Azure Speech fallback has a key. */
export async function getOnlineVoiceStatus(): Promise<OnlineVoiceStatus> {
  try {
    const response = await fetch(`${import.meta.env.BASE_URL}api/tts/status`, {
      headers: { Accept: 'application/json' },
    })
    if (!response.ok) return 'off'
    const data = (await response.json()) as { configured?: boolean }
    return data.configured ? 'on' : 'off'
  } catch {
    return 'off'
  }
}

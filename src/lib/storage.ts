import type { AppData, Settings, Word } from '../types'
import { CATEGORIES, PARTS_OF_SPEECH } from '../types'
import { createSrs } from './srs'

export const STORAGE_KEY = 'nl-vocab:v1'

export const DEFAULT_SETTINGS: Settings = {
  theme: 'system',
  rate: 0.9,
  dailyGoal: 20,
  autoLookup: true,
}

export function createWord(partial: Partial<Word> = {}): Word {
  const now = Date.now()
  return {
    id: crypto.randomUUID(),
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
    favorite: false,
    status: 'learning',
    createdAt: now,
    updatedAt: now,
    srs: createSrs(now),
    ...partial,
  }
}

export function cleanWord(raw: unknown): Word | null {
  if (!raw || typeof raw !== 'object') return null
  const value = raw as Record<string, unknown>
  const dutch = typeof value.dutch === 'string' ? value.dutch.trim() : ''
  const english = typeof value.english === 'string' ? value.english.trim() : ''
  if (!dutch || !english) return null

  const text = (key: string) => (typeof value[key] === 'string' ? (value[key] as string) : '')
  const pos = PARTS_OF_SPEECH.includes(value.pos as never) ? (value.pos as Word['pos']) : 'other'
  const category = CATEGORIES.includes(value.category as never)
    ? (value.category as Word['category'])
    : 'General Vocabulary'
  const rawSrs = (value.srs ?? {}) as Record<string, unknown>
  const srs = {
    due: typeof rawSrs.due === 'number' ? rawSrs.due : Date.now(),
    interval: typeof rawSrs.interval === 'number' ? rawSrs.interval : 0,
    ease: typeof rawSrs.ease === 'number' ? rawSrs.ease : 2.5,
    reps: typeof rawSrs.reps === 'number' ? rawSrs.reps : 0,
    lapses: typeof rawSrs.lapses === 'number' ? rawSrs.lapses : 0,
    lastReviewed: typeof rawSrs.lastReviewed === 'number' ? rawSrs.lastReviewed : null,
  }

  return {
    id: typeof value.id === 'string' && value.id ? value.id : crypto.randomUUID(),
    kind: value.kind === 'phrase' ? 'phrase' : 'word',
    dutch,
    english,
    arabic: text('arabic'),
    soundHint: text('soundHint'),
    pos,
    plural: text('plural'),
    pastTense: text('pastTense'),
    pastParticiple: text('pastParticiple'),
    example: text('example'),
    exampleTranslation: text('exampleTranslation'),
    notes: text('notes'),
    category,
    favorite: value.favorite === true,
    status: value.status === 'learned' ? 'learned' : 'learning',
    createdAt: typeof value.createdAt === 'number' ? value.createdAt : Date.now(),
    updatedAt: typeof value.updatedAt === 'number' ? value.updatedAt : Date.now(),
    srs,
  }
}

/** Read a saved or cloud notebook, and fill in anything that is missing. */
export function cleanAppData(raw: unknown): AppData {
  {
    const parsed = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
    const words = Array.isArray(parsed.words)
      ? parsed.words.map(cleanWord).filter((w): w is Word => w !== null)
      : []
    const rawSettings = (parsed.settings ?? {}) as Record<string, unknown>
    const theme =
      rawSettings.theme === 'light' || rawSettings.theme === 'dark' ? rawSettings.theme : 'system'
    const settings: Settings = {
      theme,
      rate:
        typeof rawSettings.rate === 'number'
          ? Math.min(1.5, Math.max(0.5, rawSettings.rate))
          : DEFAULT_SETTINGS.rate,
      dailyGoal:
        typeof rawSettings.dailyGoal === 'number' && rawSettings.dailyGoal > 0
          ? Math.round(rawSettings.dailyGoal)
          : DEFAULT_SETTINGS.dailyGoal,
      autoLookup:
        typeof rawSettings.autoLookup === 'boolean'
          ? rawSettings.autoLookup
          : DEFAULT_SETTINGS.autoLookup,
    }
    const reviews =
      parsed.reviews && typeof parsed.reviews === 'object'
        ? Object.fromEntries(
            Object.entries(parsed.reviews as Record<string, unknown>)
              .filter(([, count]) => typeof count === 'number')
              .map(([day, count]) => [day, count as number]),
          )
        : {}
    const tombstones: Record<string, number> =
      parsed.tombstones && typeof parsed.tombstones === 'object'
        ? Object.fromEntries(
            Object.entries(parsed.tombstones as Record<string, unknown>).filter(
              (entry): entry is [string, number] => typeof entry[1] === 'number',
            ),
          )
        : {}
    return { version: 1, words, settings, reviews, tombstones }
  }
}

/** An empty notebook for a new user. */
export function freshData(): AppData {
  return {
    version: 1,
    words: [],
    settings: DEFAULT_SETTINGS,
    reviews: {},
    tombstones: {},
  }
}

export function loadData(): AppData {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return freshData()
    return cleanAppData(JSON.parse(raw))
  } catch {
    return { version: 1, words: [], settings: DEFAULT_SETTINGS, reviews: {}, tombstones: {} }
  }
}

export function saveData(data: AppData): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data))
  } catch {
    // Storage can be full or disabled. The session keeps working in memory.
  }
}

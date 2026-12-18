export const PARTS_OF_SPEECH = [
  'noun',
  'verb',
  'adjective',
  'adverb',
  'phrase',
  'other',
] as const

export type PartOfSpeech = (typeof PARTS_OF_SPEECH)[number]

export const CATEGORIES = [
  'Daily Life',
  'Work',
  'Food',
  'Travel',
  'Feelings',
  'Conversations',
  'Grammar',
  'General Vocabulary',
] as const

export type Category = (typeof CATEGORIES)[number]

export type LearningStatus = 'learning' | 'learned'

/** Words and useful phrases share one notebook. */
export type Kind = 'word' | 'phrase'

export interface SrsState {
  /** Timestamp when the card is next due. */
  due: number
  /** Current interval in days. 0 means the card is new or in relearning. */
  interval: number
  /** Ease factor used by the scheduler. */
  ease: number
  reps: number
  lapses: number
  lastReviewed: number | null
}

export interface Word {
  id: string
  /** Missing in older saves; treat it as a word. */
  kind?: Kind
  dutch: string
  english: string
  arabic: string
  /** Simple respelling to help with pronunciation, e.g. "KHOO-duh-MOR-khuh". */
  soundHint: string
  pos: PartOfSpeech
  plural: string
  pastTense: string
  pastParticiple: string
  example: string
  exampleTranslation: string
  notes: string
  category: Category
  favorite: boolean
  status: LearningStatus
  createdAt: number
  updatedAt: number
  srs: SrsState
}

export type Grade = 'again' | 'hard' | 'good' | 'easy'

export interface Settings {
  theme: 'light' | 'dark' | 'system'
  /** Speech rate for the Dutch voice. 1 is normal speed. */
  rate: number
  /** Number of reviews that count as a full day of progress. */
  dailyGoal: number
  /** Fill the meaning and example suggestions automatically. */
  autoLookup: boolean
}

export interface AppData {
  version: 1
  words: Word[]
  settings: Settings
  /** Number of reviews per day, keyed by YYYY-MM-DD. */
  reviews: Record<string, number>
  /** Deleted word ids and the time of the delete, so sync keeps the delete. */
  tombstones: Record<string, number>
}

export type WordInput = Omit<Word, 'id' | 'createdAt' | 'updatedAt' | 'srs' | 'favorite' | 'status'>

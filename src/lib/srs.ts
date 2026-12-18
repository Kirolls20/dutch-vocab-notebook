import type { Grade, SrsState } from '../types'

const DAY = 86_400_000
const MINUTE = 60_000

export function createSrs(now = Date.now()): SrsState {
  return { due: now, interval: 0, ease: 2.5, reps: 0, lapses: 0, lastReviewed: null }
}

/**
 * A small spaced repetition scheduler, based on SM-2.
 * "Again" brings the card back in 10 minutes and it repeats in this session.
 */
export function schedule(state: SrsState, grade: Grade, now = Date.now()): SrsState {
  let { interval, ease, reps, lapses } = state
  ease = Math.min(3, Math.max(1.3, ease))
  reps += 1

  switch (grade) {
    case 'again':
      lapses += 1
      ease = Math.max(1.3, ease - 0.2)
      interval = 0
      return { due: now + 10 * MINUTE, interval, ease, reps, lapses, lastReviewed: now }
    case 'hard':
      ease = Math.max(1.3, ease - 0.15)
      interval = interval > 0 ? Math.max(1, interval * 1.2) : 1
      break
    case 'good':
      interval = reps === 1 ? 1 : reps === 2 ? 3 : Math.max(1, interval * ease)
      break
    case 'easy':
      ease = Math.min(3, ease + 0.15)
      interval = reps === 1 ? 4 : Math.max(4, interval * ease * 1.3)
      break
  }

  return {
    due: now + Math.round(interval * DAY),
    interval: Math.round(interval * 10) / 10,
    ease,
    reps,
    lapses,
    lastReviewed: now,
  }
}

export function isDue(state: SrsState, now = Date.now()): boolean {
  return state.due <= now
}

export const GRADE_LABELS: Record<Grade, string> = {
  again: 'Again',
  hard: 'Hard',
  good: 'Good',
  easy: 'Easy',
}

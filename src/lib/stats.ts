import { isDue } from './srs'
import { startOfWeek, dayKey } from './date'
import type { Word } from '../types'

export function dueCount(words: Word[], now = Date.now()): number {
  return words.filter((w) => isDue(w.srs, now)).length
}

export function addedThisWeek(words: Word[]): number {
  const start = startOfWeek()
  return words.filter((w) => w.createdAt >= start).length
}

export function reviewsToday(reviews: Record<string, number>): number {
  return reviews[dayKey()] ?? 0
}

import type { Word } from '../types'
import { cleanWord } from './storage'
import { dayKey } from './date'

const MAX_WORDS = 5000
const MAX_FILE_BYTES = 10 * 1024 * 1024

export interface BackupFile {
  app: 'dutch-vocab'
  version: 1
  exportedAt: string
  words: Word[]
}

export function buildBackup(words: Word[]): string {
  const file: BackupFile = {
    app: 'dutch-vocab',
    version: 1,
    exportedAt: new Date().toISOString(),
    words,
  }
  return JSON.stringify(file, null, 2)
}

export function backupFileName(): string {
  return `dutch-vocabulary-${dayKey()}.json`
}

export function downloadBackup(words: Word[]): void {
  const blob = new Blob([buildBackup(words)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = backupFileName()
  document.body.append(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

/** Read a backup file and return clean words, or throw a message for the user. */
export function parseBackup(text: string, sizeInBytes = text.length): Word[] {
  if (sizeInBytes > MAX_FILE_BYTES) {
    throw new Error('This file is too large. Choose a backup file under 10 MB.')
  }

  let parsed: unknown
  try {
    parsed = JSON.parse(text)
  } catch {
    throw new Error('This file is not valid JSON.')
  }

  const list = Array.isArray(parsed)
    ? parsed
    : parsed && typeof parsed === 'object' && Array.isArray((parsed as { words?: unknown }).words)
      ? ((parsed as { words: unknown[] }).words as unknown[])
      : null

  if (!list) {
    throw new Error('This is not a vocabulary backup. The file needs a "words" list.')
  }
  if (list.length === 0) {
    throw new Error('This backup has no words.')
  }
  if (list.length > MAX_WORDS) {
    throw new Error(`This backup has more than ${MAX_WORDS} words.`)
  }

  const words = list.map(cleanWord).filter((word): word is Word => word !== null)
  if (words.length === 0) {
    throw new Error('This backup has no valid words. Each word needs a Dutch word and an English meaning.')
  }
  return words
}

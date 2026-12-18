import type { AppData, Word } from '../types'
import { fetchNotebook, saveNotebook } from './notebookStore'
import { cleanAppData } from './storage'

/** Read the notebook of the logged-in user. */
export async function loadRemote(): Promise<AppData | null> {
  const raw = await fetchNotebook()
  if (!raw) return null
  return cleanAppData(JSON.parse(raw))
}

/** Save the notebook of the logged-in user. */
export async function saveRemote(app: AppData): Promise<void> {
  await saveNotebook(app)
}

/**
 * Combine two notebooks without losing work.
 * A word wins when its `updatedAt` is newer. A delete wins over an older edit.
 */
export function mergeNotebook(
  local: AppData,
  remote: AppData,
): { data: AppData; changed: boolean } {
  let changed = false

  const tombstones: Record<string, number> = { ...remote.tombstones }
  for (const [id, at] of Object.entries(local.tombstones)) {
    if ((tombstones[id] ?? 0) < at) {
      tombstones[id] = at
      changed = true
    }
  }

  const byId = new Map<string, Word>()
  for (const word of local.words) byId.set(word.id, word)
  for (const word of remote.words) {
    const existing = byId.get(word.id)
    if (!existing) {
      byId.set(word.id, word)
      changed = true
    } else if ((word.updatedAt ?? 0) > (existing.updatedAt ?? 0)) {
      byId.set(word.id, word)
      changed = true
    }
  }

  const kept = Array.from(byId.values()).filter(
    (word) => (tombstones[word.id] ?? 0) <= (word.updatedAt ?? 0),
  )
  if (kept.length !== byId.size) changed = true
  kept.sort((a, b) => b.createdAt - a.createdAt || a.id.localeCompare(b.id))

  const reviews = { ...local.reviews }
  for (const [day, count] of Object.entries(remote.reviews)) {
    if (count > (reviews[day] ?? 0)) {
      reviews[day] = count
      changed = true
    }
  }

  return {
    data: { version: 1, words: kept, settings: local.settings, reviews, tombstones },
    changed,
  }
}

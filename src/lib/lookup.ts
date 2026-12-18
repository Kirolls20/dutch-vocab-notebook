export interface LookupExample {
  dutch: string
  english: string
}

export interface LookupResult {
  word: string
  translation: string
  examples: LookupExample[]
}

/** Free look-up: English meaning from MyMemory, examples from Tatoeba. */
export async function lookUpWord(word: string): Promise<LookupResult> {
  const clean = word.trim()
  if (!clean) throw new Error('Enter a Dutch word first.')

  const response = await fetch(
    `${import.meta.env.BASE_URL}api/lookup?word=${encodeURIComponent(clean)}`,
    { headers: { Accept: 'application/json' } },
  )
  const data = (await response.json().catch(() => ({}))) as Partial<LookupResult> & {
    error?: string
  }
  if (!response.ok) {
    throw new Error(data.error ?? 'Look-up is not available right now.')
  }
  if (!data.translation) throw new Error('No translation found.')

  return {
    word: data.word ?? clean,
    translation: data.translation,
    examples: Array.isArray(data.examples) ? data.examples.slice(0, 3) : [],
  }
}

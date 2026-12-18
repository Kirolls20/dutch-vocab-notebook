export interface Segment {
  text: string
  match: boolean
}

const escapeRegExp = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/**
 * Turn a stem into a pattern that allows common Dutch spelling changes:
 * doubled vowels (wonen → woon) and doubled final consonants.
 */
function stemPattern(stem: string): string {
  let pattern = escapeRegExp(stem)
  pattern = pattern.replace(/([aeiou])([bcdfghjklmnpqrstvwxz])$/, '$1{1,2}$2')
  pattern = pattern.replace(/([bcdfghjklmnpqrstvwxz])$/, '$1{1,2}')
  return pattern
}

/** Possible stems of a Dutch word, so "gezellig" matches "gezellige". */
function stemsOf(word: string): string[] {
  const base = word
    .trim()
    .toLowerCase()
    .replace(/^(de|het|een)\s+/, '')
  const stems = new Set<string>([base])
  for (const suffix of ['en', 'e', 's', 'de', 'te']) {
    if (base.endsWith(suffix) && base.length - suffix.length >= 3) {
      stems.add(base.slice(0, -suffix.length))
    }
  }
  return [...stems].filter((s) => s.length >= 3)
}

/**
 * Split a sentence into parts and mark the occurrence of the word,
 * including simple inflections. Returns one unmarked part when no match exists.
 */
export function splitHighlight(sentence: string, word: string): Segment[] {
  if (!sentence.trim() || !word.trim()) return [{ text: sentence, match: false }]

  for (const stem of stemsOf(word)) {
    const re = new RegExp(`\\b${stemPattern(stem)}(?:e|en|s|de|te|n|t)?\\b`, 'i')
    const found = re.exec(sentence)
    if (found && found.index >= 0) {
      const start = found.index
      const end = start + found[0].length
      const parts: Segment[] = []
      if (start > 0) parts.push({ text: sentence.slice(0, start), match: false })
      parts.push({ text: sentence.slice(start, end), match: true })
      if (end < sentence.length) parts.push({ text: sentence.slice(end), match: false })
      return parts
    }
  }
  return [{ text: sentence, match: false }]
}

export function cn(...values: Array<string | false | null | undefined>): string {
  return values.filter(Boolean).join(' ')
}

import type { Middleware } from './sync-api.mjs'

export interface LookupExample {
  dutch: string
  english: string
}

export interface LookupResult {
  word: string
  translation: string
  examples: LookupExample[]
}

export function createLookupHandler(): Middleware

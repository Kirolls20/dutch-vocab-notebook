import type { Middleware } from './sync-api.mjs'

export interface TtsOptions {
  key: string
  region: string
  voice: string
}

export function buildSsml(text: string, rate: number, voice: string): string
export function createTtsHandler(options: TtsOptions): Middleware

import type { Connect, Plugin } from 'vite'
import { createTtsHandler, type TtsOptions } from './server/tts-api.mjs'

export { buildSsml } from './server/tts-api.mjs'
export type { TtsOptions } from './server/tts-api.mjs'

/**
 * Serves Dutch audio at /api/tts?text=...&rate=0.9 and status at /api/tts/status.
 * The logic lives in server/tts-api.mjs, so the dev server and the hosted
 * server (server.mjs) use the same code.
 */
export function dutchTts(options: TtsOptions): Plugin {
  const handler = createTtsHandler(options) as unknown as Connect.NextHandleFunction

  return {
    name: 'dutch-tts',
    configureServer(server) {
      server.middlewares.use(handler)
    },
    configurePreviewServer(server) {
      server.middlewares.use(handler)
    },
  }
}

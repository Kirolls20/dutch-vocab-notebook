import type { Connect, Plugin } from 'vite'
import { createLookupHandler } from './server/lookup-api.mjs'

export type { LookupExample, LookupResult } from './server/lookup-api.mjs'

/**
 * Free word look-up at /api/lookup?word=...
 * Translation comes from MyMemory, examples come from Tatoeba.
 * The logic lives in server/lookup-api.mjs, so the dev server and the hosted
 * server (server.mjs) use the same code.
 */
export function dutchLookup(): Plugin {
  const handler = createLookupHandler() as unknown as Connect.NextHandleFunction

  return {
    name: 'dutch-lookup',
    configureServer(server) {
      server.middlewares.use(handler)
    },
    configurePreviewServer(server) {
      server.middlewares.use(handler)
    },
  }
}

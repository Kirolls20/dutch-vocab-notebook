import { resolve } from 'node:path'
import type { Connect, Plugin } from 'vite'
import { createSyncHandler } from './server/sync-api.mjs'

/**
 * Accounts and sync with a local SQLite file: data/notebooks.db
 * The logic lives in server/sync-api.mjs, so the hosted server (server.mjs)
 * and the dev server use the same code.
 */
export function dutchSync(): Plugin {
  const handler = createSyncHandler({
    dbFile: resolve(process.cwd(), 'data', 'notebooks.db'),
  }) as unknown as Connect.NextHandleFunction

  return {
    name: 'dutch-sync',
    configureServer(server) {
      server.middlewares.use(handler)
    },
    configurePreviewServer(server) {
      server.middlewares.use(handler)
    },
  }
}

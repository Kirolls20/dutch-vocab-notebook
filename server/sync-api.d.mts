import type { IncomingMessage, ServerResponse } from 'node:http'

export interface SyncOptions {
  /** Path of the SQLite file. Defaults to data/notebooks.db in the working folder. */
  dbFile?: string
}

export type Middleware = (
  req: IncomingMessage,
  res: ServerResponse,
  next?: (error?: unknown) => void,
) => void

export function createSyncHandler(options?: SyncOptions): Middleware

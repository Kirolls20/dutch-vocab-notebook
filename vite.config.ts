import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import { dutchTts } from './vite-plugin-tts'
import { dutchLookup } from './vite-plugin-lookup'
import { dutchSync } from './vite-plugin-sync'

export default defineConfig(({ mode }) => {
  // Non-VITE variables stay on the server, so the key never reaches the browser.
  const env = loadEnv(mode, process.cwd(), '')

  return {
    plugins: [
      react(),
      dutchTts({
        key: env.AZURE_SPEECH_KEY ?? '',
        region: env.AZURE_SPEECH_REGION ?? '',
        voice: env.AZURE_SPEECH_VOICE || 'nl-NL-FennaNeural',
      }),
      dutchLookup(),
      dutchSync(),
    ],
    server: { host: '127.0.0.1', port: 5173 },
    preview: { host: '127.0.0.1', port: 4173 },
  }
})

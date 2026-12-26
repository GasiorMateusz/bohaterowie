import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { defineConfig, loadEnv } from 'vite'
import { defaultBalance } from '../server/src/config/balance.js'
import {
  defaultMatchSettings,
  matchSettingLimits,
} from '../server/src/config/match-settings.js'

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../..')

export default defineConfig(({ mode }) => {
  const environment = loadEnv(mode, projectRoot, '')
  const serverPort = environment.PORT ?? '3000'
  const serverTarget =
    environment.VITE_SERVER_TARGET ?? `http://127.0.0.1:${serverPort}`

  return {
    envDir: projectRoot,
    // Prices and limits shown in the UI come from the server configuration, so
    // that the two cannot differ. The server still decides every action.
    define: {
      __BALANCE__: JSON.stringify(defaultBalance),
      __MATCH_SETTINGS__: JSON.stringify({
        limits: matchSettingLimits,
        defaults: defaultMatchSettings(defaultBalance),
      }),
    },
    server: {
      host: '0.0.0.0',
      proxy: {
        '/health': {
          target: serverTarget,
        },
        '/matchmake': {
          target: serverTarget,
        },
        // Room connections use /{processId}/{roomId}?sessionId=...
        '^/[\\w-]+/[\\w-]+\\?(.*&)?sessionId=': {
          target: serverTarget,
          ws: true,
        },
      },
    },
  }
})

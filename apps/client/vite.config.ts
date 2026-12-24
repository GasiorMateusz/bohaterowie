import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { defineConfig, loadEnv } from 'vite'

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../..')

export default defineConfig(({ mode }) => {
  const environment = loadEnv(mode, projectRoot, '')
  const serverPort = environment.PORT ?? '3000'
  const serverTarget =
    environment.VITE_SERVER_TARGET ?? `http://127.0.0.1:${serverPort}`

  return {
    envDir: projectRoot,
    server: {
      host: '0.0.0.0',
      proxy: {
        '/health': {
          target: serverTarget,
        },
        '/matchmake': {
          target: serverTarget,
          ws: true,
        },
      },
    },
  }
})

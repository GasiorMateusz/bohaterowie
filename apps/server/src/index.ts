import { existsSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import express from 'express'
import { config as loadDotEnv } from 'dotenv'
import { defaultBalance } from './config/balance.js'
import { loadEnvironment } from './config/environment.js'
import { checkDefaultMatchSettings } from './config/match-settings.js'
import { validateBalance } from './config/validate-balance.js'
import { startGameServer } from './transport/colyseus/game-server.js'
import { registerHealthRoute } from './transport/http/health-route.js'
import { getLanAddresses } from './transport/network-addresses.js'

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../../..')
loadDotEnv({ path: resolve(projectRoot, '.env'), quiet: true })

const { host, port } = loadEnvironment()
const balance = validateBalance(defaultBalance)
checkDefaultMatchSettings(balance)
const clientDist = resolve(process.cwd(), '../client/dist')
const hasClientBuild = existsSync(clientDist)

await startGameServer({
  host,
  port,
  handleSignals: true,
  balance,
  configureHttp: (app) => {
    registerHealthRoute(app)
    if (hasClientBuild) {
      app.use(express.static(clientDist))
    }
  },
})

console.log(`Game server listening on http://${host}:${port}`)
for (const address of getLanAddresses()) {
  console.log(`LAN client (npm run dev:lan): http://${address}:5173`)
  if (hasClientBuild) {
    console.log(`LAN client (built): http://${address}:${port}`)
  }
}

import { existsSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import express from 'express'
import { Server } from 'colyseus'
import { config as loadDotEnv } from 'dotenv'
import { loadEnvironment } from './config/environment.js'
import { getLanAddresses } from './transport/network-addresses.js'
import { registerHealthRoute } from './transport/http/health-route.js'
import { SessionRoom } from './transport/colyseus/session-room.js'

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../../..')
loadDotEnv({ path: resolve(projectRoot, '.env') })

const { host, port } = loadEnvironment()
const clientDist = resolve(process.cwd(), '../client/dist')

const gameServer = new Server({
  express: (app) => {
    registerHealthRoute(app)

    if (existsSync(clientDist)) {
      app.use(express.static(clientDist))
    }
  },
})
gameServer.define('game', SessionRoom)

await gameServer.listen(port, host)

console.log(`Game server listening on http://${host}:${port}`)
for (const address of getLanAddresses()) {
  console.log(`LAN client: http://${address}:5173`)
}

import type { Application } from 'express'
import type { ServerHealth } from '@heroes/shared'

export function registerHealthRoute(app: Application): void {
  app.get('/health', (_request, response) => {
    const health: ServerHealth = { status: 'ok', service: 'heroes-server' }
    response.json(health)
  })
}

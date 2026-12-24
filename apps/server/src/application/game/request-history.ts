import type { ClientCommand } from '@heroes/shared'
import type { RuleViolation } from '../../kernel/index.js'

export interface DecidedRequest {
  /** Null when the command was accepted. */
  rejection: RuleViolation | null
}

/** A real match needs a few hundred; the limit only stops a runaway client. */
const maxRequests = 2_000

/** What the server decided about the requests of one player. */
export class RequestHistory {
  private readonly requests = new Map<
    string,
    DecidedRequest & { command: string }
  >()

  /** Undefined for a new request; `REUSED` when the command was another one. */
  find(
    requestId: string,
    command: ClientCommand,
  ): DecidedRequest | 'REUSED' | undefined {
    const request = this.requests.get(requestId)
    if (request === undefined) return undefined
    return request.command === serialize(command) ? request : 'REUSED'
  }

  remember(
    requestId: string,
    command: ClientCommand,
    rejection: RuleViolation | null,
  ): void {
    this.requests.set(requestId, { command: serialize(command), rejection })
    if (this.requests.size > maxRequests) {
      const [oldest] = this.requests.keys()
      if (oldest !== undefined) this.requests.delete(oldest)
    }
  }
}

/** Parsed commands always have the same key order, so their JSON is canonical. */
function serialize(command: ClientCommand): string {
  return JSON.stringify(command)
}

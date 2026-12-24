export interface ServerEnvironment {
  host: string
  port: number
}

export function loadEnvironment(
  environment: NodeJS.ProcessEnv = process.env,
): ServerEnvironment {
  const host = environment.HOST ?? '0.0.0.0'
  const portValue = environment.PORT ?? '3000'
  const port = Number(portValue)

  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error(
      `PORT must be an integer between 1 and 65535; received "${portValue}"`,
    )
  }

  if (host.trim().length === 0) {
    throw new Error('HOST must not be empty')
  }

  return { host, port }
}

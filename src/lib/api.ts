import type { Errors } from '../../shared/validation'

export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly fields: Errors = {},
  ) {
    super(message)
  }
}

/** Where the site's server is. The click-through preview puts its own here, running in the page. */
export const server = {
  origin: location.origin,
  send: (path: string, init: RequestInit): Promise<Response> => fetch(path, init),
}

export async function api<T>(method: string, path: string, body?: unknown): Promise<T> {
  let response: Response
  try {
    response = await server.send(`/api/${path}`, {
      method,
      headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    })
  } catch {
    throw new ApiError(0, 'No connection. Check your internet and try again.')
  }
  const data = await response.json().catch(() => null)
  if (response.ok && data !== null) return data as T
  if (response.status === 429) throw new ApiError(429, 'Too many tries. Wait a minute, then try again.')
  throw new ApiError(
    response.status,
    data?.error ?? 'Something went wrong on our side. Try again in a moment.',
    data?.fields,
  )
}

export const message = (error: unknown) =>
  error instanceof Error ? error.message : 'Something went wrong. Try again in a moment.'

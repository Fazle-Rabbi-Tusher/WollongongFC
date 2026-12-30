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

type Transport = (request: Request) => Promise<Response>
let transport: Transport = (request) => fetch(request)

/** Lets the click-through demo answer requests inside the browser. */
export const setTransport = (next: Transport) => {
  transport = next
}

export async function api<T>(method: string, path: string, body?: unknown): Promise<T> {
  let response: Response
  try {
    response = await transport(
      new Request(new URL(`/api/${path}`, location.origin), {
        method,
        headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
        body: body === undefined ? undefined : JSON.stringify(body),
      }),
    )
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

const encoder = new TextEncoder()
const SESSION_DAYS = 14

const hex = (buffer: ArrayBuffer) => [...new Uint8Array(buffer)].map((byte) => byte.toString(16).padStart(2, '0')).join('')

export const sha256 = async (value: string) => hex(await crypto.subtle.digest('SHA-256', encoder.encode(value)))

async function sign(secret: string, value: string) {
  const key = await crypto.subtle.importKey('raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  return hex(await crypto.subtle.sign('HMAC', key, encoder.encode(value)))
}

/** Takes the same time wherever the first difference is. */
function same(a: string, b: string) {
  let difference = a.length ^ b.length
  for (let i = 0; i < a.length; i++) difference |= a.charCodeAt(i) ^ b.charCodeAt(i % (b.length || 1))
  return difference === 0
}

export const passwordMatches = async (given: string, password: string) =>
  same(await sign(password, given), await sign(password, password))

/** The signature uses the password, so changing the password signs everyone out. */
export async function createSession(password: string, now: Date) {
  const expires = String(now.getTime() + SESSION_DAYS * 86_400_000)
  return { value: `${expires}.${await sign(`session:${password}`, expires)}`, maxAge: SESSION_DAYS * 86_400 }
}

export async function sessionIsValid(value: string | undefined, password: string, now: Date) {
  const [expires, signature] = (value ?? '').split('.')
  if (!expires || !signature || !(Number(expires) > now.getTime())) return false
  return same(signature, await sign(`session:${password}`, expires))
}

import type { Config } from '@netlify/functions'
import handler from '../../server/netlify'

export default handler

export const config: Config = {
  path: '/api/login',
  method: 'POST',
  // Slows down anyone guessing the organiser password.
  rateLimit: { windowLimit: 10, windowSize: 60, aggregateBy: ['ip', 'domain'] },
}

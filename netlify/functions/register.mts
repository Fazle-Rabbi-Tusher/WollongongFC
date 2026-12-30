import type { Config } from '@netlify/functions'
import handler from '../../server/netlify'

export default handler

export const config: Config = {
  path: '/api/register',
  method: 'POST',
  // Generous enough for several captains on the same campus Wi-Fi.
  rateLimit: { windowLimit: 12, windowSize: 60, aggregateBy: ['ip', 'domain'] },
}

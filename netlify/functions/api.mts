import type { Config } from '@netlify/functions'
import handler from '../../server/netlify'

export default handler

export const config: Config = {
  path: ['/api/tournament', '/api/entry/:key', '/api/organiser', '/api/organiser/*'],
}

import { purgeCache } from '@netlify/cache'
import type { Context } from '@netlify/functions'
import { CACHE_TAG, createApi } from './api'
import { blobStore } from './blobs'
import { mailerFromEnv, smtpMailer } from './smtp'

export default async function handler(request: Request, context: Context): Promise<Response> {
  // Previews and local runs get their own storage, so testing never touches real entries.
  const live = context.deploy?.context === 'production'
  const api = createApi({
    store: blobStore(live ? 'tournament' : 'tournament-test'),
    password: process.env.ORGANISER_PASSWORD,
    mailer: mailerFromEnv(process.env),
    connect: (mailbox) => smtpMailer(mailbox, process.env),
    purge: async () => {
      if (!live) return
      try {
        await purgeCache({ tags: [CACHE_TAG] })
      } catch (error) {
        // Not fatal: the public copy refreshes by itself within a minute.
        console.error('Cache purge failed:', error)
      }
    },
  })
  return api(request, { waitUntil: (work) => context.waitUntil(work) })
}

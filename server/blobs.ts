import { getStore } from '@netlify/blobs'
import type { Store } from './store'

/**
 * Netlify Blobs, read with strong consistency so an organiser always sees the
 * latest state. Each team and match has its own key, so two people saving at
 * the same time never overwrite each other's work.
 */
export function blobStore(name: string): Store {
  const blobs = getStore({ name, consistency: 'strong' })
  return {
    get: (key) => blobs.get(key, { type: 'json' }),
    list: async (prefix) => (await blobs.list({ prefix })).blobs.map((blob) => blob.key),
    set: async (key, value) => void (await blobs.setJSON(key, value)),
    create: async (key, value) => (await blobs.setJSON(key, value, { onlyIfNew: true })).modified,
    update: async (key, change) => {
      for (let attempt = 0; attempt < 6; attempt++) {
        const found = await blobs.getWithMetadata(key, { type: 'json' })
        if (!found) return null
        const next = change(found.data)
        const { modified } = await blobs.setJSON(key, next, { onlyIfMatch: found.etag })
        if (modified) return next
      }
      throw new Error(`Could not save ${key}: it kept changing.`)
    },
    remove: (key) => blobs.delete(key),
  }
}

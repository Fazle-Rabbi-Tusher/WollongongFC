/** The few storage operations the site needs, so tests and the demo can run without Netlify. */
export interface Store {
  get<T>(key: string): Promise<T | null>
  list(prefix: string): Promise<string[]>
  set(key: string, value: unknown): Promise<void>
  /** Returns false, and changes nothing, if the key already exists. */
  create(key: string, value: unknown): Promise<boolean>
  /** Applies a change to the latest saved value. Returns null if the key does not exist. */
  update<T>(key: string, change: (current: T) => T): Promise<T | null>
  remove(key: string): Promise<void>
}

export function memoryStore(): Store {
  const data = new Map<string, string>()
  const read = (key: string) => {
    const value = data.get(key)
    return value === undefined ? null : JSON.parse(value)
  }
  return {
    get: async (key) => read(key),
    list: async (prefix) => [...data.keys()].filter((key) => key.startsWith(prefix)),
    set: async (key, value) => void data.set(key, JSON.stringify(value)),
    create: async (key, value) => {
      if (data.has(key)) return false
      data.set(key, JSON.stringify(value))
      return true
    },
    update: async (key, change) => {
      const current = read(key)
      if (current === null) return null
      const next = change(current)
      data.set(key, JSON.stringify(next))
      return next
    },
    remove: async (key) => void data.delete(key),
  }
}

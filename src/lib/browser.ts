/** Storage can be switched off, or full. Losing it is never fatal here. */
const attempt = <T>(work: () => T): T | null => {
  try {
    return work()
  } catch {
    return null
  }
}

/** Survives a reload of this tab, which phones do when you switch apps. Cleared when the tab closes. */
export const tabStore = {
  read: <T>(key: string): T | null =>
    attempt(() => JSON.parse(sessionStorage.getItem(`wfc:${key}`) ?? 'null') as T | null),
  write: (key: string, value: unknown) => attempt(() => sessionStorage.setItem(`wfc:${key}`, JSON.stringify(value))),
  clear: (key: string) => attempt(() => sessionStorage.removeItem(`wfc:${key}`)),
}

/** The captain's own entry, so this device can find its way back to it. */
export const ownEntry = {
  read: (): string | null => {
    const key = attempt(() => localStorage.getItem('wfc:entry'))
    return key && /^[0-9a-f-]{36}$/.test(key) ? key : null
  },
  write: (key: string) => attempt(() => localStorage.setItem('wfc:entry', key)),
  clear: () => attempt(() => localStorage.removeItem('wfc:entry')),
}

/** Opens the phone's own share menu. Returns false where there is none, so the link can be copied instead. */
export async function shareLink(url: string): Promise<boolean> {
  if (!('share' in navigator)) return false
  try {
    await navigator.share({ title: document.title, url })
    return true
  } catch (error) {
    // Closing the menu without choosing anything, or tapping twice, is not a failure.
    return error instanceof DOMException && ['AbortError', 'InvalidStateError'].includes(error.name)
  }
}

/** Copies text, including inside app browsers that lack the newer clipboard. */
export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    const area = document.createElement('textarea')
    area.value = text
    area.setAttribute('readonly', '')
    area.style.cssText = 'position:fixed;top:0;opacity:0'
    document.body.append(area)
    area.select()
    const copied = attempt(() => document.execCommand('copy')) ?? false
    area.remove()
    return copied
  }
}

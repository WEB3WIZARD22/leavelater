// What this phone remembers. Some private windows refuse to remember; then it works until the page is closed.
const memory = new Map<string, string>()

export function remember(name: string, value: string) {
  memory.set(name, value)
  try { localStorage.setItem(`leavelater.${name}`, value) } catch { /* only until the page closes */ }
}

export function recall(name: string): string | null {
  try { return localStorage.getItem(`leavelater.${name}`) ?? memory.get(name) ?? null } catch { return memory.get(name) ?? null }
}

export function forget(name: string) {
  memory.delete(name)
  try { localStorage.removeItem(`leavelater.${name}`) } catch { /* it was never saved */ }
}

/** The clinics that were opened on this phone, the newest first. */
export function visited(): { code: string; name: string }[] {
  const found: { code: string; name: string; at: number }[] = []
  try {
    for (const key of Object.keys(localStorage)) {
      const code = /^leavelater\.line\.([0-9a-z]+)$/.exec(key)?.[1]
      const kept = code && JSON.parse(localStorage.getItem(key)!)
      if (kept?.line?.clinic) found.push({ code: code!, name: kept.line.clinic, at: kept.at })
    }
  } catch { /* then the person types the code */ }
  return found.sort((a, b) => b.at - a.at).slice(0, 3)
}

/** A random code for this phone. It says nothing about the person. */
export function phoneCode(): string {
  const known = recall('phone')
  if (known) return known
  const fresh = crypto.randomUUID()
  remember('phone', fresh)
  return fresh
}

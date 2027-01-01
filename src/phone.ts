// What this phone remembers. Some private windows refuse to remember; then it works until the page is closed.
const memory = new Map<string, string>()

export function remember(name: string, value: string) {
  memory.set(name, value)
  try { localStorage.setItem(`leavelater.${name}`, value) } catch { /* only until the page closes */ }
}

export function recall(name: string): string | null {
  try { return localStorage.getItem(`leavelater.${name}`) ?? memory.get(name) ?? null } catch { return memory.get(name) ?? null }
}

/** A random code for this phone. It says nothing about the person. */
export function phoneCode(): string {
  const known = recall('phone')
  if (known) return known
  const fresh = crypto.randomUUID()
  remember('phone', fresh)
  return fresh
}

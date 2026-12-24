import { useSyncExternalStore } from 'react'

export type Theme = 'system' | 'light' | 'dark'
const KEY = 'steadline-theme'
let theme: Theme = 'system'
const listeners = new Set<() => void>()
const show = () => (document.documentElement.style.colorScheme = theme === 'system' ? '' : theme)
try {
  const t = localStorage.getItem(KEY)
  if (t === 'light' || t === 'dark') theme = t
} catch { /* Storage can be refused. Then the theme lasts until you leave. */ }
show()

export function setTheme(t: Theme) {
  theme = t
  show()
  try { localStorage.setItem(KEY, t) } catch { /* As above. */ }
  for (const l of listeners) l()
}
export const useTheme = () => useSyncExternalStore((l) => { listeners.add(l); return () => listeners.delete(l) }, () => theme)

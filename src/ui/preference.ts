import { useCallback, useState } from 'react'

/** A small per-device preference. */
export function usePreference(key: string) {
  const name = `chavruta-tree/${key}`
  const [value, setValue] = useState(() => {
    try { return localStorage.getItem(name) } catch { return null }
  })
  const set = useCallback((v: string | null) => {
    setValue(v)
    try {
      if (v === null) localStorage.removeItem(name)
      else localStorage.setItem(name, v)
    } catch { /* storage may be blocked when embedded; the choice then lasts until reload */ }
  }, [name])
  return [value, set] as const
}

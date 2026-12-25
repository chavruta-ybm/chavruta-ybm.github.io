import { DemoStore } from './demoStore'
import { DeviceStore } from './deviceStore'
import type { Store } from './store'

/** Shared mode switches on by itself once both variables are set (see .env.example). */
export async function openStore(): Promise<Store> {
  if (import.meta.env.VITE_DEMO) return new DemoStore()
  const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
  const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined
  if (!url || !key) return new DeviceStore()
  const { SupabaseStore } = await import('./supabaseStore')
  return new SupabaseStore(url, key)
}

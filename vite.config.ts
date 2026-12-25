import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'

// Without the database's address the app falls back to keeping data in each visitor's own browser.
// Published by mistake, that gives everyone a separate, empty tree, so a build has to say it is meant.
function checkBuild(mode: string) {
  const env = { ...loadEnv(mode, process.cwd(), 'VITE_'), ...process.env }
  if (env.VITE_DEMO || env.VITE_DEVICE) return
  if (!env.VITE_SUPABASE_URL || !env.VITE_SUPABASE_ANON_KEY)
    throw new Error('VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY are not set, so this would not be the shared site. ' +
      'Set them in .env.local (docs/SETUP-SHARED.md, step 4), or use VITE_DEMO=1 or VITE_DEVICE=1.')
}

// Relative base, so the build works from any path (GitHub Pages, Netlify, a subfolder).
export default defineConfig(({ command, mode }) => {
  if (command === 'build') checkBuild(mode)
  return { base: './', plugins: [react()] }
})

import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv, type HtmlTagDescriptor, type Plugin } from 'vite'

// Without the database's address the app falls back to keeping data in each visitor's own browser.
// Published by mistake, that gives everyone a separate, empty tree, so a build has to say it is meant.
function checkBuild(mode: string) {
  const env = { ...loadEnv(mode, process.cwd(), 'VITE_'), ...process.env }
  if (env.VITE_DEMO || env.VITE_DEVICE) return
  if (!env.VITE_SUPABASE_URL || !env.VITE_SUPABASE_ANON_KEY)
    throw new Error('VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY are not set, so this would not be the shared site. ' +
      'Set them in .env.local (docs/SETUP-SHARED.md, step 4), or use VITE_DEMO=1 or VITE_DEVICE=1.')
}

/** The shared site: the page itself says to connect to the database and to fetch the adapter, so neither waits for the app's code. */
function headStart(url: string | undefined): Plugin {
  return {
    name: 'head-start',
    apply: 'build',
    transformIndexHtml: {
      order: 'post',
      handler(_, { bundle }) {
        if (!url) return
        const adapter = Object.values(bundle ?? {}).find((f) => f.type === 'chunk' && f.facadeModuleId?.endsWith('/supabaseStore.ts'))
        const tags: HtmlTagDescriptor[] = [{ tag: 'link', attrs: { rel: 'preconnect', href: new URL(url).origin, crossorigin: true }, injectTo: 'head-prepend' }]
        if (adapter) tags.push({ tag: 'link', attrs: { rel: 'modulepreload', crossorigin: true, href: `./${adapter.fileName}` }, injectTo: 'head' })
        return tags
      },
    },
  }
}

// Relative base, so the build works from any path (GitHub Pages, Netlify, a subfolder).
export default defineConfig(({ command, mode }) => {
  if (command === 'build') checkBuild(mode)
  const env = { ...loadEnv(mode, process.cwd(), 'VITE_'), ...process.env }
  return { base: './', plugins: [react(), headStart(env.VITE_DEMO || env.VITE_DEVICE ? undefined : env.VITE_SUPABASE_URL)] }
})

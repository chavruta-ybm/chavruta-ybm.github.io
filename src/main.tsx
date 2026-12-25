import '@fontsource-variable/assistant'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { openStore } from './data'
import { takeInvite } from './data/invite'
import { App } from './ui/App'
import './ui/styles.css'

takeInvite()
const store = await openStore()
createRoot(document.getElementById('root')!).render(<StrictMode><App store={store} /></StrictMode>)

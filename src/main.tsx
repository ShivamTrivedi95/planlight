import '@fontsource-variable/inter/opsz.css'
import { createRoot } from 'react-dom/client'
import { App } from './App.tsx'
import * as motion from './motion.ts'
import { demoPlan, largePlan } from './engine/demo.ts'
import * as store from './store.ts'
import './style.css'

createRoot(document.getElementById('root')!).render(<App />)

// For measuring from the console, in the built version too.
Object.assign(window, { views: { ...store, ...motion, openLarge: () => store.openPlan(largePlan()), openDemo: () => store.openPlan(demoPlan()) } })

import { useEffect, useState, type ComponentType } from 'react'
import type { State } from './store.ts'

/*
  What the first screen doesn't need. It's fetched right after, so by the time you ask for it, it's there.
  Unlike React's lazy, a part that has arrived is drawn at once, which the movement between views relies on.
*/

type View = ComponentType<{ s: State }>
function later(load: () => Promise<View>): { Part: View; fetch: () => Promise<unknown> } {
  let part: View | null = null
  let coming: Promise<View> | null = null
  const fetch = () => (coming ??= load().then((p) => (part = p)))
  const Part: View = (props) => {
    const [, arrived] = useState(false)
    useEffect(() => { if (!part) fetch().then(() => arrived(true)) }, [])
    const P = part
    return P && <P {...props} />
  }
  return { Part, fetch }
}

const gantt = later(() => import('./Gantt.tsx').then((m) => m.Gantt))
const panel = later(() => import('./Panel.tsx').then((m) => m.Panel))
const overview = later(() => import('./Panel.tsx').then((m) => m.Overview))
const commands = later(() => import('./Commands.tsx').then((m) => m.Commands))
const importing = later(() => import('./Import.tsx').then((m) => m.ImportDialog))
const versions = later(() => import('./Versions.tsx').then((m) => m.Versions))

export const [Gantt, Panel, Overview, Commands, ImportDialog, Versions] = [gantt.Part, panel.Part, overview.Part, commands.Part, importing.Part, versions.Part]
export const fetchRest = () => { for (const p of [gantt, panel, overview, commands, importing, versions]) p.fetch() }

/** For the keyboard shortcuts, before the Gantt itself has arrived too. */
export const ganttTools = { zoom: (_by: number) => {}, today: () => {} }

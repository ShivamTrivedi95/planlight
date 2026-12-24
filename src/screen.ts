import { useSyncExternalStore } from 'react'

/*
  One place that knows about the screen, from a folded phone to a 4K monitor. It writes what it finds on <html>
  (data-layout, data-fold, data-touch) so the styles and the code can never disagree about which layout is on.

  On a folding device that reports its hinge, the app lives on the first half and the open item on the second,
  so "width" here is the width of the half we have, not of the whole device.
*/

export type Layout = 'phone' | 'tablet' | 'desktop'
/** `wide` is a desktop with room for the sidebar beside a full table. */
export type Screen = { layout: Layout; wide: boolean; fold: 'book' | 'table' | null; touch: boolean; scale: number }

type Segments = { viewport?: { segments?: readonly DOMRect[] | null } }

function read(): Screen {
  const root = document.documentElement
  const book = matchMedia('(horizontal-viewport-segments: 2)').matches
  const table = matchMedia('(vertical-viewport-segments: 2)').matches
  const first = (window as Segments).viewport?.segments?.[0]
  const rem = parseFloat(getComputedStyle(root).fontSize)
  const width = ((book && (first?.width ?? innerWidth / 2)) || innerWidth) / (rem / 16)
  const layout = width < 600 ? 'phone' : width < 1200 ? 'tablet' : 'desktop'
  return { layout, wide: width >= 1360, fold: book ? 'book' : table ? 'table' : null, touch: matchMedia('(pointer: coarse)').matches, scale: rem / 16 }
}

let current: Screen
function update() {
  const next = read()
  if (current && JSON.stringify(next) === JSON.stringify(current)) return
  current = next
  const d = document.documentElement.dataset
  d.layout = next.layout
  d.fold = next.fold ?? ''
  d.touch = String(next.touch)
}
update()

export const screen = () => current
export const useScreen = () =>
  useSyncExternalStore((l) => {
    const changed = () => { update(); l() }
    const media = ['(horizontal-viewport-segments: 2)', '(vertical-viewport-segments: 2)', '(pointer: coarse)'].map((q) => matchMedia(q))
    addEventListener('resize', changed)
    // Unfolding doesn't always announce itself, so an invisible ruler as wide as the first half is watched too.
    const ruler = document.createElement('div')
    ruler.className = 'ruler'
    document.body.append(ruler)
    const watch = new ResizeObserver(changed)
    watch.observe(ruler)
    for (const m of media) m.addEventListener('change', changed)
    return () => {
      removeEventListener('resize', changed)
      watch.disconnect()
      ruler.remove()
      for (const m of media) m.removeEventListener('change', changed)
    }
  }, screen)

/** Heights the Gantt has to know as numbers. The styles read them from the same place, as variables. */
export function gridSizes({ layout, touch, scale }: Screen) {
  const px = (n: number) => Math.round(n * scale)
  return {
    head: px(52),
    group: px(40),
    // On a phone the name sits above its bar, so the whole width is left for time.
    row: px(layout === 'phone' ? 58 : touch ? 46 : 36),
    names: layout === 'phone' ? 0 : px(layout === 'tablet' ? 210 : 290),
  }
}

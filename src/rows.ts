import { defaultRangeExtractor, useVirtualizer, type Range } from '@tanstack/react-virtual'
import { useCallback, useLayoutEffect, useMemo, useRef, type RefObject } from 'react'

/*
  Every view draws its rows with TanStack Virtual, so 300 items and 50,000 cost the same to show.
  Two rows are always drawn, wherever you scroll: the heading you're under, and the item you're on, so the keyboard never loses its place.
*/

/** One line on screen: an item, or a group heading when id is null. */
export type Line = { key: string; id: number | null; size: number }

const placers = new Set<(id: number, y?: number) => boolean>()
/** Scrolls an item into sight in whichever view is showing. With `y`, tries to put it at that height on screen. */
export const placeRow = (id: number, y?: number) => { for (const p of placers) if (p(id, y)) return }

/** Where the next view should open. Set just before a switch, so the first thing drawn is already the right part. */
export const arrival: { id: number | null; y: number } = { id: null, y: 0 }
/** The same for a view that stays but is about to be put in another order. */
let move = 0
export const placeNext = (id: number, y: number) => { Object.assign(arrival, { id, y }); move++ }

export function useRows(pane: RefObject<HTMLElement | null>, lines: Line[], { head, pin }: { head: number; pin: number | null }) {
  const at = useMemo(() => new Map(lines.flatMap((l, i): [number, number][] => (l.id === null ? [] : [[l.id, i]]))), [lines])
  const headings = useMemo(() => lines.flatMap((l, i) => (l.id === null ? [i] : [])), [lines])
  const tops = useMemo(() => { let y = head; return lines.map((l) => (y += l.size) - l.size) }, [lines, head])
  const under = head + (headings.length ? lines[headings[0]].size : 0)

  const offset = (i: number, y: number | undefined, box: { top: number; height: number }, now: number) =>
    tops[i] - Math.max(under + 4, Math.min(y === undefined ? tops[i] - now : y - box.top, box.height - lines[i].size - 12))
  const current = (scroll: number) => headings.findLast((h) => tops[h] <= scroll + head)

  const virtual = useVirtualizer({
    count: lines.length,
    getScrollElement: () => pane.current,
    estimateSize: (i) => lines[i].size,
    getItemKey: useCallback((i: number) => lines[i].key, [lines]),
    scrollMargin: head,
    overscan: 6,
    initialOffset: () => {
      const i = arrival.id === null ? undefined : at.get(arrival.id)
      if (i === undefined) return 0
      const box = document.getElementById('stage')!.getBoundingClientRect()
      return Math.max(0, offset(i, arrival.y, box, 0))
    },
    rangeExtractor: (range: Range) => {
      const all = new Set(defaultRangeExtractor(range))
      const heading = current(tops[range.startIndex] ?? 0)
      if (heading !== undefined) all.add(heading)
      const mine = pin === null ? undefined : at.get(pin)
      if (mine !== undefined) all.add(mine)
      return [...all].sort((a, b) => a - b)
    },
  })

  // Rows are only ever drawn where they'll be seen: the scroll position is worked out first, then given to the browser.
  const moved = useRef(move)
  const next = useRef<number | null>(null)
  if (moved.current !== move && pane.current) {
    moved.current = move
    const i = arrival.id === null ? undefined : at.get(arrival.id)
    if (i !== undefined) {
      const p = pane.current
      const most = (tops.at(-1) ?? 0) + (lines.at(-1)?.size ?? 0) - p.clientHeight
      next.current = Math.max(0, Math.min(most, offset(i, arrival.y, { top: p.getBoundingClientRect().top, height: p.clientHeight }, p.scrollTop)))
      virtual.scrollOffset = next.current
    }
  }
  useLayoutEffect(() => {
    if (next.current !== null) pane.current!.scrollTop = next.current
    next.current = null
  })

  useLayoutEffect(() => {
    const place = (id: number, y?: number) => {
      const i = at.get(id)
      const p = pane.current
      if (i === undefined || !p) return false
      const next = offset(i, y, { top: p.getBoundingClientRect().top, height: p.clientHeight }, p.scrollTop)
      if (Math.abs(next - p.scrollTop) > 0.5) {
        p.scrollTop = next
        // Told straight away, so the rows are there before the next frame.
        p.dispatchEvent(new Event('scroll'))
      }
      return true
    }
    placers.add(place)
    return () => void placers.delete(place)
  })

  return { drawn: virtual.getVirtualItems(), height: tops.length ? tops.at(-1)! + lines.at(-1)!.size - head : 0, tops, at, heading: current(virtual.scrollOffset ?? 0) }
}

import { useMemo, useRef } from 'react'
import { Button, ComboBox, Input, ListBox, ListBoxItem, Popover } from 'react-aria-components'
import { suggest, type Suggestion } from './engine/query.ts'
import { Close, Search } from './icons.tsx'
import { useScreen } from './screen.ts'
import { setFilter, shown, type State } from './store.ts'

const n = (x: number) => x.toLocaleString('en-GB')

/** The filter, with ways to finish what you're typing. It works the same if you ignore them. */
export function Filter({ s }: { s: State }) {
  const { count, problems } = shown(s)
  const { layout } = useScreen()
  const open = useRef(false)
  const size = s.items.size
  const ideas = useMemo(() => suggest(s.filter, s.owners, s.streams), [s.filter, s.owners, s.streams])
  return (
    <ComboBox className="filter" data-empty={s.filter ? undefined : ''} aria-label="Filter items" allowsCustomValue items={ideas} inputValue={s.filter} selectedKey={null} isInvalid={problems.length > 0}
      onInputChange={(v) => v !== s.filter && setFilter(v)} onSelectionChange={(k) => { const idea = ideas.find((i) => i.id === k); if (idea) setFilter(idea.text) }} onOpenChange={(o) => void (open.current = o)}>
      <Search aria-hidden />
      <Input id="filter" placeholder={layout === 'phone' ? 'Filter, like owner:kofi' : 'Filter: diffuser, owner:kofi, due<7d'} spellCheck={false} autoComplete="off" aria-describedby="filter-note"
        onKeyDownCapture={(e) => { if (e.key === 'Escape' && !open.current && s.filter) { e.stopPropagation(); setFilter('') } }} />
      <small id="filter-note" role="status" title={problems[0]}>{problems[0] ?? (count === size ? `${n(count)} items` : `${n(count)} of ${n(size)}`)}</small>
      <Button slot={null} className="clear" aria-label="Clear filter" onPress={() => { setFilter(''); document.getElementById('filter')?.focus() }}><Close weight="bold" aria-hidden /></Button>
      <Popover className="pop ideas" UNSTABLE_portalContainer={document.querySelector('.bar-row') ?? undefined} offset={9} placement="bottom start">
        <ListBox<Suggestion>>{(i) => <ListBoxItem id={i.id} textValue={i.text}><span>{i.hint}</span><code>{i.label}</code></ListBoxItem>}</ListBox>
      </Popover>
    </ComboBox>
  )
}

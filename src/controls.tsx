import { useEffect, useState, type ReactNode } from 'react'
import {
  Button, Dialog, DialogTrigger, Header, Input, Label, ListBox, ListBoxItem, Menu, MenuItem, MenuSection, Popover, SearchField, Select, SelectValue, Switch, Text, ToggleButton, ToggleButtonGroup, Tooltip, TooltipTrigger,
  UNSTABLE_Toast as Toast, UNSTABLE_ToastContent as ToastContent, UNSTABLE_ToastQueue as ToastQueue, UNSTABLE_ToastRegion as ToastRegion, type Key,
} from 'react-aria-components'
import { Avatar } from './bits.tsx'
import { OWNERS, PRIORITIES, PRIORITY_NAMES, STATUSES, STATUS_NAMES, type Owner, type Priority, type Status } from './data.ts'
import { Check, Close, Down, PriorityIcon, Search, StatusIcon, VIEW_ICONS } from './icons.tsx'
import { itemEl } from './motion.ts'
import { useScreen } from './screen.ts'
import { many, onSay, set, setField, setFilter, shown, switchView, VIEWS, type Field, type State, type Toast as Message, type View } from './store.ts'

/* Every control in the app is React Aria: focus, keyboard, touch, screen readers and right-to-left come from there. */

export function IconButton({ label, keys, onPress, isDisabled, children }: { label: string; keys?: string; onPress?: () => void; isDisabled?: boolean; children: ReactNode }) {
  return (
    <TooltipTrigger delay={500} closeDelay={0}>
      <Button className="icon-button" aria-label={label} onPress={onPress} isDisabled={isDisabled}>{children}</Button>
      <Tooltip className="tooltip" offset={6}>{label}{keys && <kbd>{keys}</kbd>}</Tooltip>
    </TooltipTrigger>
  )
}

const VIEW_NAMES: Record<View, string> = { list: 'List', board: 'Board', gantt: 'Gantt' }
export function Views({ view }: { view: View }) {
  return (
    <ToggleButtonGroup aria-label="View" className="views" selectionMode="single" disallowEmptySelection selectedKeys={[view]} onSelectionChange={(k) => switchView([...k][0] as View)}>
      {VIEWS.map((v) => {
        const I = VIEW_ICONS[v]
        return <ToggleButton key={v} id={v}><I weight={v === view ? 'fill' : 'regular'} aria-hidden />{VIEW_NAMES[v]}</ToggleButton>
      })}
    </ToggleButtonGroup>
  )
}

export function Filter({ s }: { s: State }) {
  const { count, unknown } = shown(s)
  const { layout } = useScreen()
  const note = unknown.length ? `“${unknown[0]}” isn't a filter` : count === s.items.size ? `${count} items` : `${count} of ${s.items.size}`
  return (
    <SearchField className="filter" value={s.filter} onChange={setFilter} isInvalid={unknown.length > 0} aria-label="Filter items">
      <Search aria-hidden />
      <Input id="filter" placeholder={layout === 'phone' ? 'Filter, like owner:kofi' : 'Filter: diffuser, owner:kofi, is:late'} spellCheck={false} aria-describedby="filter-note" />
      <small id="filter-note" role="status">{note}</small>
      <Button className="clear" aria-label="Clear filter"><Close weight="bold" aria-hidden /></Button>
    </SearchField>
  )
}

export function Choose<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: Record<T, string>; onChange: (v: T) => void }) {
  return (
    <Select className="choose" selectedKey={value} onSelectionChange={(k) => onChange(k as T)}>
      <Label>{label}</Label>
      <Button><SelectValue /><Down weight="bold" aria-hidden /></Button>
      <Popover className="pop" offset={6}>
        <ListBox>
          {Object.entries(options).map(([k, name]) => (
            <ListBoxItem key={k} id={k} textValue={name as string}>{({ isSelected }) => <><span>{name as string}</span>{isSelected && <Check weight="bold" aria-hidden />}</>}</ListBoxItem>
          ))}
        </ListBox>
      </Popover>
    </Select>
  )
}

export function Toggle({ isSelected, onChange, children }: { isSelected: boolean; onChange: (v: boolean) => void; children: ReactNode }) {
  return <Switch className="toggle" isSelected={isSelected} onChange={onChange}><span>{children}</span><i aria-hidden="true" /></Switch>
}

export function Drop({ label, keys, icon, isOpen, onOpenChange, children }: { label: string; keys?: string; icon: ReactNode; isOpen?: boolean; onOpenChange?: (v: boolean) => void; children: ReactNode }) {
  return (
    <DialogTrigger isOpen={isOpen} onOpenChange={onOpenChange}>
      <IconButton label={label} keys={keys}>{icon}</IconButton>
      <Popover className="pop sheet-pop" offset={8} placement="bottom end"><Dialog aria-label={label}>{children}</Dialog></Popover>
    </DialogTrigger>
  )
}

/* The one menu behind every status, priority and owner. */

const CHOICES: Record<Field, { title: string; list: readonly string[]; name: (k: string) => string; icon: (k: string) => ReactNode }> = {
  status: { title: 'Status', list: STATUSES, name: (k) => STATUS_NAMES[k as Status], icon: (k) => <StatusIcon status={k as Status} /> },
  priority: { title: 'Priority', list: PRIORITIES, name: (k) => PRIORITY_NAMES[k as Priority], icon: (k) => <PriorityIcon priority={k as Priority} /> },
  owner: { title: 'Owner', list: OWNERS, name: (k) => k, icon: (k) => <Avatar owner={k as Owner} /> },
}

export function PickMenu({ s }: { s: State }) {
  const { menu } = s
  if (!menu) return null
  const c = CHOICES[menu.field]
  const values = new Set(menu.ids.map((id) => s.items.get(id)![menu.field] as string))
  const pick = (k: Key) => {
    set({ menu: null })
    setField(menu.ids, menu.field, k as never)
    // The change may have rebuilt the item in another group. Keyboard focus follows it there.
    requestAnimationFrame(() => { if (document.activeElement === document.body && s.focus !== null) itemEl(s.focus)?.focus({ preventScroll: true }) })
  }
  return (
    <Popover className="pop" triggerRef={{ current: menu.anchor }} isOpen onOpenChange={(o) => !o && set({ menu: null })} placement="bottom start" offset={4}>
      <Menu aria-label={c.title} autoFocus="first" selectionMode="single" selectedKeys={values.size === 1 ? values : []} onAction={pick}>
        <MenuSection>
          <Header>{menu.ids.length > 1 ? `${c.title} of ${many(menu.ids.length)}` : c.title}</Header>
          {c.list.map((k) => <MenuItem key={k} id={k} textValue={c.name(k)}>{c.icon(k)}<Text slot="label">{c.name(k)}</Text>{values.size === 1 && values.has(k) && <Check weight="bold" aria-hidden />}</MenuItem>)}
        </MenuSection>
      </Menu>
    </Popover>
  )
}

/* Messages. React Aria reads them out, keeps them while you hover or focus them. F6 (keys.ts) jumps to them. */

const queue = new ToastQueue<Message>({ maxVisibleToasts: 1 })
let last: string | null = null
onSay((t) => {
  if (last) queue.close(last)
  last = queue.add(t, { timeout: 6000 })
})
export function Messages() {
  return (
    <ToastRegion queue={queue} className="toasts" aria-label="Messages">
      {({ toast }) => (
        <Toast toast={toast} className="toast">
          <ToastContent><Text slot="title">{toast.content.text}</Text></ToastContent>
          {toast.content.action && <Button onPress={() => { queue.close(toast.key); toast.content.action!.run() }}>{toast.content.action.label}</Button>}
          <Button slot="close" aria-label="Dismiss" className="dismiss"><Close weight="bold" aria-hidden /></Button>
        </Toast>
      )}
    </ToastRegion>
  )
}

export type Theme = 'system' | 'light' | 'dark'
export function useTheme() {
  const [theme, setTheme] = useState<Theme>('system')
  useEffect(() => { document.documentElement.style.colorScheme = theme === 'system' ? '' : theme }, [theme])
  return [theme, setTheme] as const
}

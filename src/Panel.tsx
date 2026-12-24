import { parseDate, type CalendarDate } from '@internationalized/date'
import { useEffect, useRef, useState } from 'react'
import {
  Button, Calendar, CalendarCell, CalendarGrid, CalendarGridBody, CalendarGridHeader, CalendarHeaderCell, DateInput, DatePicker, DateSegment, Dialog, Group, Heading, I18nProvider, Input, Label, NumberField, Popover, TextArea, TextField,
} from 'react-aria-components'
import { Avatar, Pick } from './bits.tsx'
import { PRIORITY_NAMES, STATUS_NAMES, type Item } from './data.ts'
import { fromIso, isoDate, range, shortDate, toDay, TODAY_WORK, toWork } from './dates.ts'
import { Close, Dates, Left, Minus, Plus, Right, StatusIcon } from './icons.tsx'
import { isLate } from './query.ts'
import { followers } from './schedule.ts'
import { closeItem, goTo, launch, setField, setSpans, type State } from './store.ts'

export function Panel({ s }: { s: State }) {
  const item = s.items.get(s.focus!)!
  const box = useRef<HTMLDivElement>(null)
  // Enter opens the item to work in it, so keyboard focus goes in. A click leaves it where it was.
  useEffect(() => { if (s.open === 'key') box.current?.querySelector<HTMLElement>('[data-pick]')?.focus() }, [s.open])
  return (
    <div className="panel" ref={box}>
      <header>
        <span>{item.stream} · LA-{item.id}</span>
        <Button className="icon-button" aria-label="Close item" onPress={closeItem}><Close weight="bold" aria-hidden /></Button>
      </header>
      <Title key={item.id + item.title} item={item} />
      <dl>
        <dt>Status</dt><dd><Pick field="status" item={item} tab>{STATUS_NAMES[item.status]}</Pick></dd>
        <dt>Owner</dt><dd><Pick field="owner" item={item} tab>{item.owner}</Pick></dd>
        <dt>Priority</dt><dd><Pick field="priority" item={item} tab>{PRIORITY_NAMES[item.priority]}</Pick></dd>
        <dt>Starts</dt><dd>{item.start === null
          ? <Button className="soft" onPress={() => setSpans(new Map([[item.id, { start: TODAY_WORK, len: item.len }]]))}><Plus weight="bold" aria-hidden />Add dates</Button>
          : <Starts key={item.start} item={item} start={item.start} />}</dd>
        {item.start !== null && !item.milestone && <><dt>Takes</dt><dd>
          <NumberField className="number" aria-label="Working days" value={item.len} minValue={1} maxValue={200} onChange={(len) => len >= 1 && setSpans(new Map([[item.id, { start: item.start!, len: Math.round(len) }]]))}>
            <Group><Button slot="decrement"><Minus weight="bold" aria-hidden /></Button><Input /><Button slot="increment"><Plus weight="bold" aria-hidden /></Button></Group>
          </NumberField>
          <span className="quiet">working {item.len === 1 ? 'day' : 'days'}</span>
        </dd></>}
      </dl>
      <Links s={s} title="Waits for" ids={item.deps} />
      <Links s={s} title="Holds up" ids={followers(s.items).get(item.id) ?? []} />
    </div>
  )
}

function Title({ item }: { item: Item }) {
  const [text, setText] = useState(item.title)
  return (
    <TextField className="name-field" aria-label="Title" value={text} onChange={(v) => setText(v.replace(/\n/g, ' '))} onBlur={() => (text.trim() ? setField([item.id], 'title', text.trim()) : setText(item.title))}>
      <TextArea rows={1} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); e.currentTarget.blur() } }} />
    </TextField>
  )
}

/** Typing a date passes through dates you don't mean, so it only counts when you leave the field or pick from the calendar. */
function Starts({ item, start }: { item: Item; start: number }) {
  const was = parseDate(isoDate(toDay(start)))
  const [draft, setDraft] = useState<CalendarDate | null>(was)
  const save = (d: CalendarDate | null) => {
    if (!d) return setDraft(was)
    const next = toWork(fromIso(d.toString()))
    if (next === start) setDraft(was)
    else setSpans(new Map([[item.id, { start: next, len: item.len }]]))
  }
  return (
    <I18nProvider locale="en-GB">
      <DatePicker className="date" aria-label="Starts" value={draft} onChange={(d) => setDraft(d as CalendarDate | null)} onBlur={() => save(draft)} onOpenChange={(open) => !open && setDraft((d) => (save(d), d))}
        minValue={parseDate('2020-01-01')} maxValue={parseDate('2040-12-31')}>
        <Label className="sr">Starts</Label>
        <Group><DateInput>{(segment) => <DateSegment segment={segment} />}</DateInput><Button aria-label="Choose from a calendar"><Dates weight="bold" aria-hidden /></Button></Group>
        <Popover className="pop" offset={6}>
          <Dialog>
            <Calendar firstDayOfWeek="mon">
              <header><Button slot="previous"><Left weight="bold" aria-hidden /></Button><Heading /><Button slot="next"><Right weight="bold" aria-hidden /></Button></header>
              <CalendarGrid>
                <CalendarGridHeader>{(d) => <CalendarHeaderCell>{d}</CalendarHeaderCell>}</CalendarGridHeader>
                <CalendarGridBody>{(d) => <CalendarCell date={d} />}</CalendarGridBody>
              </CalendarGrid>
            </Calendar>
          </Dialog>
        </Popover>
      </DatePicker>
    </I18nProvider>
  )
}

function Links({ s, title, ids }: { s: State; title: string; ids: number[] }) {
  if (!ids.length) return null
  return (
    <section>
      <h2>{title} <span className="count">{ids.length}</span></h2>
      <ul>
        {ids.map((id) => {
          const i = s.items.get(id)!
          return <li key={id}><Button className="link" onPress={() => goTo(id)}><StatusIcon status={i.status} named /><span>{i.title}</span>{i.start !== null && <small className={isLate(i) ? 'late' : ''}>{shortDate(toDay(i.start + i.len - 1))}</small>}</Button></li>
        })}
      </ul>
    </section>
  )
}

/** The second half of a folding screen, when no item is open: what needs attention. */
export function Overview({ s }: { s: State }) {
  const late = [...s.items.values()].filter(isLate).sort((a, b) => a.start! + a.len - b.start! - b.len)
  const end = launch(s)
  return (
    <div className="panel">
      <header><span>Overview</span></header>
      <h2 className="big">{end.start === null ? 'No launch date' : `Launch on ${shortDate(toDay(end.start))}`}</h2>
      <section>
        <h3>Late <span className="count">{late.length}</span></h3>
        <ul>{late.map((i) => <li key={i.id}><Button className="link" onPress={() => goTo(i.id, true)}><Avatar owner={i.owner} /><span>{i.title}</span><small className="late">{range(i.start! + i.len - 1, 1)}</small></Button></li>)}</ul>
      </section>
    </div>
  )
}

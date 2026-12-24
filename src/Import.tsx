import { useMemo, useState } from 'react'
import { Button, Dialog, DropZone, FileTrigger, Heading, Modal, ModalOverlay, type FileDropItem } from 'react-aria-components'
import { Choose } from './controls.tsx'
import { dateOrder, FIELDS, toItems, type DateOrder, type FieldId } from './engine/csv.ts'
import { namesIn } from './engine/items.ts'
import { readFile, type Sheet } from './files.ts'
import { Close, File as FileIcon, Late } from './icons.tsx'
import { addItems, many, nextFree, openPlan, set, type State } from './store.ts'

const DATES: Record<DateOrder, string> = { dmy: 'Day first, 31/12/2027', mdy: 'Month first, 12/31/2027' }
const close = () => set({ dialog: null })

/** From a file to items, with every guess shown so it can be corrected before anything changes. */
export function ImportDialog({ s }: { s: State }) {
  return (
    <ModalOverlay className="scrim" isDismissable isOpen={s.dialog === 'import'} onOpenChange={(o) => !o && close()}>
      <Modal className="window"><Dialog className="import"><Steps /></Dialog></Modal>
    </ModalOverlay>
  )
}

function Steps() {
  const [sheet, setSheet] = useState<Sheet | null>(null)
  const [wrong, setWrong] = useState('')
  const [asked, setAsked] = useState<DateOrder | null>(null)
  const take = async (file?: File) => {
    if (!file) return
    const got = await readFile(file)
    if (typeof got === 'string') return setWrong(got)
    setWrong('')
    setAsked(null)
    setSheet(got)
  }
  const map = sheet?.map
  const found = useMemo(() => (sheet && map ? dateOrder(sheet.rows.flatMap((r) => [r[map.start ?? -1] ?? '', r[map.due ?? -1] ?? ''])) : null), [sheet, map])
  const read = useMemo(() => (sheet && map?.title !== undefined ? toItems(sheet.rows, map, asked ?? found ?? 'dmy') : null), [sheet, map, asked, found])
  const slashed = !!sheet && !!map && !found && sheet.rows.some((r) => /^\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4}/.test((r[map.start ?? -1] ?? '') || (r[map.due ?? -1] ?? '')))
  const columns = sheet ? { '-1': 'Not in the file', ...Object.fromEntries(sheet.head.map((h, n) => [n, h || `Column ${n + 1}`])) } as Record<string, string> : {}

  return (
    <>
      <header><Heading slot="title">Import a spreadsheet</Heading><Button className="icon-button" aria-label="Close" onPress={close}><Close weight="bold" aria-hidden /></Button></header>
      {!sheet && (
        <DropZone className="drop" getDropOperation={() => 'copy'} onDrop={async (e) => { const f = e.items.find((i): i is FileDropItem => i.kind === 'file'); take(await f?.getFile()) }}>
          <FileIcon aria-hidden />
          <p>Drop a CSV file here, or choose one. It stays on your computer.</p>
          <FileTrigger acceptedFileTypes={['.csv', '.tsv', '.txt', 'text/csv']} onSelect={(l) => take(l?.[0])}><Button className="soft">Choose a file</Button></FileTrigger>
        </DropZone>
      )}
      {wrong && <p className="problem" role="alert"><Late weight="fill" aria-hidden />{wrong}</p>}
      {sheet && map && (
        <>
          <p className="quiet">{sheet.name}, {sheet.rows.length.toLocaleString('en-GB')} rows. Check that each column went to the right place.</p>
          <div className="mapping">
            {(Object.keys(FIELDS) as FieldId[]).map((f) => (
              <div key={f}>
                <Choose label={FIELDS[f]} value={String(map[f] ?? -1)} options={columns} onChange={(v) => setSheet({ ...sheet, map: { ...map, [f]: v === '-1' ? undefined : Number(v) } })} />
                <span className="quiet">{map[f] === undefined ? '' : sheet.rows.find((r) => r[map[f]!])?.[map[f]!]}</span>
              </div>
            ))}
            {slashed && <div><Choose<DateOrder> label="Dates are" value={asked ?? 'dmy'} options={DATES} onChange={setAsked} /><span className="quiet">These dates can be read two ways</span></div>}
          </div>
          <div role="status">
            {!read && <p className="problem"><Late weight="fill" aria-hidden />Choose the column that holds the names.</p>}
            {read && read.problems.length > 0 && (
              <ul className="problems">
                {read.problems.map((p) => <li key={p.what} className="problem"><Late weight="fill" aria-hidden /><span><b>{p.rows.length === 1 ? `Row ${p.rows[0]}` : `${p.rows.length.toLocaleString('en-GB')} rows`}</b> {p.rows.length === 1 ? p.what : p.what.replace(/^has /, 'have ').replace(/^is /, 'are ').replace(/^waits /, 'wait ')}{p.rows.length > 1 && <small> (rows {p.rows.slice(0, 5).join(', ')}{p.rows.length > 5 ? ' and more' : ''})</small>}</span></li>)}
              </ul>
            )}
          </div>
          <footer>
            <Button className="soft" onPress={() => setSheet(null)}>Another file</Button>
            <Button className="soft" isDisabled={!read?.items.length} onPress={() => { const { items } = toItems(sheet.rows, map, asked ?? found ?? 'dmy', nextFree()); close(); setTimeout(() => addItems(items, `import of ${sheet.name}`), 50) }}>Add to this plan</Button>
            <Button className="soft main" isDisabled={!read?.items.length} onPress={() => openPlan({ name: sheet.name, items: new Map(read!.items.map((i) => [i.id, i])), ...namesIn(read!.items), goal: null })}>Open {many(read?.items.length ?? 0)}</Button>
          </footer>
        </>
      )}
    </>
  )
}

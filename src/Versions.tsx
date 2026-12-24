import { Button, Dialog, Heading, Modal, ModalOverlay } from 'react-aria-components'
import { Close } from './icons.tsx'
import { set, type State } from './store.ts'
import { VERSIONS } from './versions.ts'

const day = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })

/** What changed, version by version. The top one is what you're using now. */
export function Versions({ s }: { s: State }) {
  return (
    <ModalOverlay className="scrim" isDismissable isOpen={s.dialog === 'versions'} onOpenChange={(o) => !o && set({ dialog: null })}>
      <Modal className="window tall">
        <Dialog className="versions">
          <header><Heading slot="title">Version history</Heading><Button className="icon-button" aria-label="Close" onPress={() => set({ dialog: null })}><Close weight="bold" aria-hidden /></Button></header>
          <ol tabIndex={0} aria-label="Versions, newest first">
            {VERSIONS.map((v, n) => (
              <li key={v.number}>
                <div className="when"><b>{v.number}</b>{n === 0 && <span className="now">You’re on this</span>}<time dateTime={v.date}>{day.format(new Date(v.date))}</time></div>
                <div>
                  <h3>{v.name}</h3>
                  <ul>{v.changes.map((c) => <li key={c.what}><small>{c.kind}</small><span>{c.what}</span></li>)}</ul>
                </div>
              </li>
            ))}
          </ol>
        </Dialog>
      </Modal>
    </ModalOverlay>
  )
}

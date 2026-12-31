import { useState } from 'react'
import CardTable from './CardTable'

// Portrait phones: the card still lies on the table, but the camera shows one page at a time.
// Each view is a book state and a camera pan. Turning from one to the next flips the sheet or
// only moves the camera, the same as on the desktop spread.
const VIEWS = [
  { step: 0, pan: 'center' }, // front cover
  { step: 1, pan: 'left' }, // inside left (page 2)
  { step: 1, pan: 'right' }, // inside right (page 3)
  { step: 2, pan: 'center' }, // back cover
]

export default function PortraitCard({ found, onOpen }) {
  const [idx, setIdx] = useState(0)
  const view = VIEWS[idx]
  const go = (n) => setIdx(Math.max(0, Math.min(VIEWS.length - 1, n)))

  return (
    <div className="p-wrap">
      <div className="p-top">Each label is a memory. Tap one to open it</div>

      <div className="p-sheet">
        <CardTable
          step={view.step}
          pan={view.pan}
          found={found}
          onOpen={onOpen}
          onCover={() => go(1)}
        />
      </div>

      <div className="p-bar">
        <button type="button" onClick={() => go(idx - 1)} disabled={idx === 0}>‹ Prev</button>
        <div className="dots">
          {VIEWS.map((_, i) => <span key={i} className={i === idx ? 'on' : ''} />)}
        </div>
        <button type="button" onClick={() => go(idx + 1)} disabled={idx === VIEWS.length - 1}>Next ›</button>
      </div>
    </div>
  )
}

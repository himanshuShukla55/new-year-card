import { useState } from 'react'
import './App.css'
import CardTable from './components/CardTable'
import PortraitCard from './components/PortraitCard'
import Letter from './components/Letter'
import usePortrait from './hooks/usePortrait'

const STEP_LABELS = ['Front', 'Inside', 'Back']

export default function App() {
  const portrait = usePortrait()
  const [step, setStep] = useState(0)
  const [found, setFound] = useState(() => new Set())
  const [active, setActive] = useState(null)

  const openMemory = (memory) => {
    setFound((prevSet) => new Set(prevSet).add(memory.id))
    setActive(memory)
  }

  if (portrait) {
    return (
      <main>
        <PortraitCard found={found} onOpen={openMemory} />
        <Letter memory={active} onClose={() => setActive(null)} />
      </main>
    )
  }

  return (
    <main className="stage">
      <div className="status">
        <span>Each label is a memory. Tap one to open it</span>
      </div>

      <div className="book-wrap">
        <CardTable step={step} found={found} onOpen={openMemory} onCover={() => setStep(1)} />
      </div>

      <nav className="nav">
        <button type="button" onClick={() => setStep(Math.max(0, step - 1))} disabled={step === 0}>‹ Prev</button>
        <span className="nav-label">{STEP_LABELS[step]}</span>
        <button type="button" onClick={() => setStep(Math.min(2, step + 1))} disabled={step === 2}>Next ›</button>
      </nav>

      <Letter memory={active} onClose={() => setActive(null)} />
    </main>
  )
}

import { useEffect, useMemo, useRef, useState } from 'react'
import CardSearch from './components/CardSearch'
import CardTile from './components/CardTile'
import FusionResults from './components/FusionResults'
import { computeFusions } from './lib/fusions'

const MAX_HAND_SIZE = 5

function useClock() {
  const [now, setNow] = useState(() => new Date())

  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 15000)
    return () => clearInterval(id)
  }, [])

  return now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
}

function WindowTitle({ children, active, icon = '/icons/shell32_21.ico' }) {
  return (
    <div className={`win95-title ${active ? '' : 'inactive'}`}>
      <span style={{ display: 'flex', alignItems: 'center', overflow: 'hidden' }}>
        <img src={icon} alt="" className="win95-title-icon" />
        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{children}</span>
      </span>
      <span className="win95-title-controls">
        <span className="btn-minimize">_</span>
        <span className="btn-maximize">&#9633;</span>
        <span>&#10005;</span>
      </span>
    </div>
  )
}

function App() {
  const [hand, setHand] = useState([])
  const [activeWindow, setActiveWindow] = useState('search')
  const clock = useClock()

  const windowRefs = {
    search: useRef(null),
    hand: useRef(null),
    fusions: useRef(null),
  }

  const results = useMemo(() => computeFusions(hand), [hand])

  function addCard(card) {
    setHand((prev) => {
      if (prev.length >= MAX_HAND_SIZE) return prev
      if (prev.some((c) => c.number === card.number)) return prev
      return [...prev, card]
    })
  }

  function removeCard(number) {
    setHand((prev) => prev.filter((c) => c.number !== number))
  }

  function clearHand() {
    setHand([])
  }

  function focusWindow(id) {
    setActiveWindow(id)
    windowRefs[id].current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  const windows = [
    { id: 'search', iconSrc: '/icons/winrep_206.ico', label: 'Card_Search.exe' },
    { id: 'hand', iconSrc: '/icons/shell32_29.ico', label: `Your_Hand (${hand.length}/${MAX_HAND_SIZE})` },
    { id: 'fusions', iconSrc: '/icons/shell32_171.ico', label: `Possible_Fusions (${results.length})` },
  ]

  return (
    <div>
      <header className="site-banner">
        <h1 className="site-title">Forbidden Memories</h1>
        <p className="site-subtitle">Fusion Calculator</p>
      </header>

      <main style={{ maxWidth: 960, margin: '0 auto', padding: '0 12px 24px', display: 'flex', flexDirection: 'column', gap: 14 }}>
        <section className="win95" ref={windowRefs.search} onMouseDown={() => setActiveWindow('search')}>
          <WindowTitle active={activeWindow === 'search'} icon="/icons/winrep_206.ico">
            Card_Search.exe
          </WindowTitle>
          <div className="win95-body">
            <CardSearch onSelect={addCard} disabled={hand.length >= MAX_HAND_SIZE} />
          </div>
        </section>

        <section className="win95" ref={windowRefs.hand} onMouseDown={() => setActiveWindow('hand')}>
          <WindowTitle active={activeWindow === 'hand'} icon="/icons/shell32_29.ico">
            Your Hand ({hand.length}/{MAX_HAND_SIZE})
          </WindowTitle>
          <div className="win95-body">
            <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: hand.length === 0 ? 0 : 8 }}>
              <button type="button" className="btn-95" disabled={hand.length === 0} onClick={clearHand}>
                Clear All
              </button>
            </div>
            {hand.length === 0 ? (
              <p style={{ textAlign: 'center', fontStyle: 'italic', color: '#555', margin: '18px 0' }}>
                ~ no cards selected yet ~
              </p>
            ) : (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))', gap: 10 }}>
                {hand.map((card) => (
                  <CardTile key={card.number} card={card} onRemove={() => removeCard(card.number)} />
                ))}
              </div>
            )}
          </div>
        </section>

        <section className="win95" ref={windowRefs.fusions} onMouseDown={() => setActiveWindow('fusions')}>
          <WindowTitle active={activeWindow === 'fusions'} icon="/icons/shell32_171.ico">
            Possible Fusions ({results.length})
          </WindowTitle>
          <div className="win95-body">
            <FusionResults results={results} selectedCount={hand.length} />
          </div>
        </section>
      </main>

      <div className="taskbar">
        <div className="taskbar-start">
          <span className="taskbar-start-icon" />
          Start
        </div>
        <div className="taskbar-sep" />
        {windows.map((w) => (
          <div
            key={w.id}
            className={`taskbar-task ${activeWindow === w.id ? 'active' : ''}`}
            onClick={() => focusWindow(w.id)}
          >
            {w.iconSrc ? <img src={w.iconSrc} alt="" className="taskbar-task-icon" /> : w.icon} {w.label}
          </div>
        ))}
        <div className="taskbar-tray">
          <a href="https://yugipedia.com" target="_blank" rel="noreferrer" className="taskbar-credit">
            Data: Yugipedia
          </a>
          <span className="taskbar-tray-sep" />
          {clock}
        </div>
      </div>
    </div>
  )
}

export default App

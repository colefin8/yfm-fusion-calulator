import { useEffect, useMemo, useRef, useState } from 'react'
import CardSearch from './components/CardSearch'
import CardTile from './components/CardTile'
import FusionResults from './components/FusionResults'
import Board from './components/Board'
import FusionChoiceModal from './components/FusionChoiceModal'
import { computeFusions, collectLeafCards, boardLeafIsValid } from './lib/fusions'
import { isMonster } from './lib/cards'

const MAX_HAND_SIZE = 5
const MAX_BOARD_MONSTERS = 5
const MAX_BOARD_SPELLS = 5

function leftmostFreeIndex(slots) {
  return slots.findIndex((slot) => slot === null)
}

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
  const [boardMonsters, setBoardMonsters] = useState(() => Array(MAX_BOARD_MONSTERS).fill(null))
  const [boardSpells, setBoardSpells] = useState(() => Array(MAX_BOARD_SPELLS).fill(null))
  const [fusionChoice, setFusionChoice] = useState(null)
  const [boardNotice, setBoardNotice] = useState('')
  const [activeWindow, setActiveWindow] = useState('search')
  const clock = useClock()
  const noticeTimeout = useRef(null)

  const windowRefs = {
    search: useRef(null),
    hand: useRef(null),
    board: useRef(null),
    fusions: useRef(null),
  }

  // Board monsters count as fusion material too, tagged so we know which
  // hand cards vs. which board slot to clear out once a fusion is applied.
  const materialTokens = useMemo(() => {
    const handTokens = hand.map((card) => ({ ...card, __source: 'hand' }))
    const boardTokens = boardMonsters
      .map((slot, idx) => (slot ? { ...slot.card, __source: 'board', __slotIndex: idx } : null))
      .filter(Boolean)
    return [...handTokens, ...boardTokens]
  }, [hand, boardMonsters])

  const results = useMemo(() => {
    return computeFusions(materialTokens)
      .map(({ resultCard, derivations }) => ({
        resultCard,
        derivations: derivations.filter(boardLeafIsValid),
      }))
      .filter((r) => r.derivations.length > 0)
  }, [materialTokens])

  const canReturnToHand = hand.length < MAX_HAND_SIZE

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

  function showNotice(message) {
    setBoardNotice(message)
    if (noticeTimeout.current) clearTimeout(noticeTimeout.current)
    noticeTimeout.current = setTimeout(() => setBoardNotice(''), 3500)
  }

  function handleHandMonsterClick(card) {
    const idx = leftmostFreeIndex(boardMonsters)
    if (idx === -1) {
      showNotice('The board has no empty monster space.')
      return
    }
    removeCard(card.number)
    setBoardMonsters((prev) => prev.map((slot, i) => (i === idx ? { card, isFusion: false } : slot)))
  }

  function handleHandSpellClick(card) {
    const idx = leftmostFreeIndex(boardSpells)
    if (idx === -1) {
      showNotice('The board has no empty spell/trap space.')
      return
    }
    removeCard(card.number)
    setBoardSpells((prev) => prev.map((slot, i) => (i === idx ? { card } : slot)))
  }

  function handleHandCardClick(card) {
    if (isMonster(card)) handleHandMonsterClick(card)
    else handleHandSpellClick(card)
  }

  function removeBoardMonster(idx) {
    const slot = boardMonsters[idx]
    if (!slot) return
    setBoardMonsters((prev) => prev.map((s, i) => (i === idx ? null : s)))
    addCard(slot.card)
  }

  function removeBoardSpell(idx) {
    const slot = boardSpells[idx]
    if (!slot) return
    setBoardSpells((prev) => prev.map((s, i) => (i === idx ? null : s)))
    addCard(slot.card)
  }

  function applyFusionDerivation(resultCard, node) {
    const leaves = collectLeafCards(node)
    const boardLeaf = leaves.find((c) => c.__source === 'board')
    const existingFusionIdx = boardMonsters.findIndex((slot) => slot?.isFusion)

    if (existingFusionIdx !== -1 && (!boardLeaf || boardLeaf.__slotIndex !== existingFusionIdx)) {
      showNotice('Only one monster on the board can be a fusion at a time. Remove it first.')
      return
    }

    const targetIdx = boardLeaf ? boardLeaf.__slotIndex : leftmostFreeIndex(boardMonsters)
    if (targetIdx === -1) {
      showNotice('The board has no empty monster space.')
      return
    }

    const handLeafNumbers = new Set(leaves.filter((c) => c.__source === 'hand').map((c) => c.number))
    setHand((prev) => prev.filter((c) => !handLeafNumbers.has(c.number)))
    setBoardMonsters((prev) => prev.map((s, i) => (i === targetIdx ? { card: resultCard, isFusion: true } : s)))
  }

  function handleFusionResultClick({ resultCard, derivations }) {
    if (derivations.length === 1) {
      applyFusionDerivation(resultCard, derivations[0])
    } else {
      setFusionChoice({
        resultName: resultCard.name,
        options: derivations.map((node) => ({ node })),
        onChoose: (option) => {
          applyFusionDerivation(resultCard, option.node)
          setFusionChoice(null)
        },
      })
    }
  }

  function focusWindow(id) {
    setActiveWindow(id)
    windowRefs[id].current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  const windows = [
    { id: 'search', iconSrc: '/icons/winrep_206.ico', label: 'Card_Search.exe' },
    { id: 'hand', iconSrc: '/icons/shell32_29.ico', label: `Your_Hand (${hand.length}/${MAX_HAND_SIZE})` },
    { id: 'board', iconSrc: '/icons/board.ico', label: 'Board.exe' },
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
              <>
                <p style={{ fontSize: 11, fontStyle: 'italic', color: '#555', margin: '0 0 8px' }}>
                  Click a card to send it to the Board.
                </p>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))', gap: 10 }}>
                  {hand.map((card) => (
                    <CardTile
                      key={card.number}
                      card={card}
                      onClick={() => handleHandCardClick(card)}
                      onRemove={() => removeCard(card.number)}
                    />
                  ))}
                </div>
              </>
            )}
          </div>
        </section>

        <section className="win95" ref={windowRefs.board} onMouseDown={() => setActiveWindow('board')}>
          <WindowTitle active={activeWindow === 'board'} icon="/icons/board.ico">
            Board.exe
          </WindowTitle>
          <div className="win95-body">
            {boardNotice && (
              <p style={{ fontSize: 11, color: '#8b1a1a', fontWeight: 'bold', margin: '0 0 8px' }}>{boardNotice}</p>
            )}
            <p style={{ fontSize: 11, fontStyle: 'italic', color: '#555', margin: '0 0 8px' }}>
              Monsters on the board are automatically included in Possible Fusions below.
            </p>
            <Board
              monsters={boardMonsters}
              spells={boardSpells}
              onMonsterRemove={removeBoardMonster}
              onSpellRemove={removeBoardSpell}
              canReturnToHand={canReturnToHand}
            />
          </div>
        </section>

        <section className="win95" ref={windowRefs.fusions} onMouseDown={() => setActiveWindow('fusions')}>
          <WindowTitle active={activeWindow === 'fusions'} icon="/icons/shell32_171.ico">
            Possible Fusions ({results.length})
          </WindowTitle>
          <div className="win95-body">
            <FusionResults
              results={results}
              selectedCount={materialTokens.length}
              onResultClick={handleFusionResultClick}
            />
          </div>
        </section>
      </main>

      <FusionChoiceModal choice={fusionChoice} onCancel={() => setFusionChoice(null)} />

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

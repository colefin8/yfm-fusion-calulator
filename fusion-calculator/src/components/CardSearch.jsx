import { useEffect, useRef, useState } from 'react'
import { searchCards } from '../lib/cards'

export default function CardSearch({ onSelect, disabled }) {
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState(false)
  const [highlighted, setHighlighted] = useState(0)
  const containerRef = useRef(null)

  const results = searchCards(query)

  useEffect(() => {
    setHighlighted(0)
  }, [query])

  useEffect(() => {
    function handleOutsideClick(e) {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false)
      }
    }
    document.addEventListener('mousedown', handleOutsideClick)
    return () => document.removeEventListener('mousedown', handleOutsideClick)
  }, [])

  function handlePick(card) {
    onSelect(card)
    setQuery('')
    setOpen(false)
  }

  function handleKeyDown(e) {
    if (!open || results.length === 0) return
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setHighlighted((i) => Math.min(i + 1, results.length - 1))
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setHighlighted((i) => Math.max(i - 1, 0))
    } else if (e.key === 'Enter') {
      e.preventDefault()
      handlePick(results[highlighted])
    } else if (e.key === 'Escape') {
      setOpen(false)
    }
  }

  return (
    <div ref={containerRef}>
      <label htmlFor="card-search-input" style={{ display: 'block', fontWeight: 'bold', marginBottom: 4 }}>
        Find-A-Card&#8482;:
      </label>
      <div style={{ display: 'flex', gap: 6 }}>
        <input
          id="card-search-input"
          type="text"
          placeholder={disabled ? 'Hand full (5/5)!' : 'type a card name...'}
          className="field-95"
          style={{ flex: 1 }}
          value={query}
          disabled={disabled}
          onChange={(e) => {
            setQuery(e.target.value)
            setOpen(true)
          }}
          onFocus={() => setOpen(true)}
          onKeyDown={handleKeyDown}
        />
        <button type="button" className="btn-95" disabled={disabled || !query.trim()} onClick={() => results[0] && handlePick(results[0])}>
          GO!
        </button>
      </div>

      {open && query.trim() && (
        <ul className="listbox-95">
          {results.length === 0 && <li className="listbox-95-empty">no cards found, try again!</li>}
          {results.map((card, idx) => (
            <li
              key={card.number}
              className={`listbox-95-item ${idx === highlighted ? 'active' : ''}`}
              onClick={() => handlePick(card)}
              onMouseEnter={() => setHighlighted(idx)}
            >
              <span>{card.name}</span>
              <span>#{String(card.number).padStart(3, '0')}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

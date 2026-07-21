const SPELL_TRAP_COLOR = {
  Magic: '#1a6b1a',
  Trap: '#8b1a1a',
  Ritual: '#1a3f8b',
  Equip: '#8b6b1a',
}

export default function SolitaireCard({ card, onRemove }) {
  const monster = card.type !== undefined
  const hasData = monster || card.card_type !== undefined

  return (
    <div className="solitaire-card">
      {onRemove && (
        <span
          className="solitaire-card-remove"
          role="button"
          tabIndex={0}
          aria-label={`Remove ${card.name}`}
          onClick={(e) => {
            e.stopPropagation()
            onRemove()
          }}
        >
          &#10005;
        </span>
      )}
      <div className="solitaire-card-name" title={card.name}>
        {card.name}
      </div>
      {!hasData && <div className="solitaire-card-line" style={{ fontStyle: 'italic', color: '#666' }}>no data</div>}
      {monster && (
        <>
          <div className="solitaire-card-line">
            {card.type} · Lv{card.level}
          </div>
          <div className="solitaire-card-line">
            {card.atk} / {card.def}
          </div>
        </>
      )}
      {!monster && hasData && (
        <div className="solitaire-card-line" style={{ color: SPELL_TRAP_COLOR[card.card_type], fontWeight: 'bold' }}>
          {card.card_type}
        </div>
      )}
    </div>
  )
}

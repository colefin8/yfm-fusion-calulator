import SolitaireCard from './SolitaireCard'

function EmptySlot({ label }) {
  return <div className="solitaire-empty" title={label} />
}

export default function Board({ monsters, spells, onMonsterRemove, onSpellRemove, canReturnToHand }) {
  return (
    <div className="solitaire-table">
      <div className="solitaire-row">
        {monsters.map((slot, idx) =>
          slot ? (
            <SolitaireCard
              key={idx}
              card={slot.card}
              onRemove={canReturnToHand ? () => onMonsterRemove(idx) : undefined}
            />
          ) : (
            <EmptySlot key={idx} label="empty monster space" />
          )
        )}
      </div>
      <div className="solitaire-row">
        {spells.map((slot, idx) =>
          slot ? (
            <SolitaireCard
              key={idx}
              card={slot.card}
              onRemove={canReturnToHand ? () => onSpellRemove(idx) : undefined}
            />
          ) : (
            <EmptySlot key={idx} label="empty spell/trap space" />
          )
        )}
      </div>
    </div>
  )
}

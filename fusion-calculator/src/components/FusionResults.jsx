import CardTile from './CardTile'
import { isLinearDerivation, linearLeaves } from '../lib/fusions'

function assignLeafNumbers(node, counter, map) {
  if (node.type === 'card') {
    if (!map.has(node.card)) map.set(node.card, counter.n++)
    return
  }
  assignLeafNumbers(node.a, counter, map)
  assignLeafNumbers(node.b, counter, map)
}

function renderTreeExpr(node, map) {
  if (node.type === 'card') return String(map.get(node.card))
  return `(${renderTreeExpr(node.a, map)} + ${renderTreeExpr(node.b, map)})`
}

function Derivation({ node }) {
  if (isLinearDerivation(node)) {
    const leaves = linearLeaves(node)
    return (
      <div style={{ margin: '2px 0 4px' }}>
        {leaves.map((card, idx) => (
          <div key={idx}>
            {idx + 1}. {card.name}
          </div>
        ))}
      </div>
    )
  }

  // rare case: two independent sub-fusions merged together, can't be
  // expressed as a single in-game selection order — show the grouping.
  const map = new Map()
  assignLeafNumbers(node, { n: 1 }, map)
  const leaves = [...map.entries()].sort((a, b) => a[1] - b[1])
  return (
    <div style={{ margin: '2px 0 4px' }}>
      {leaves.map(([card, num]) => (
        <div key={num}>
          {num}. {card.name}
        </div>
      ))}
      <div style={{ marginTop: 2, fontStyle: 'italic' }}>{renderTreeExpr(node, map)}</div>
    </div>
  )
}

function HowTo() {
  return (
    <fieldset className="groupbox-95" style={{ margin: '4px 0' }}>
      <legend>How To Use This Thing</legend>
      <ol style={{ margin: '4px 2px 2px', paddingLeft: 18, fontSize: 11, lineHeight: 1.6 }}>
        <li>
          Type a card name into <b>Card_Search.exe</b> above and pick it from the list to add it to{' '}
          <b>Your Hand</b> (up to 5 cards.)
        </li>
        <li>Once you've got 2 or more cards, this window fills in with every fusion they can produce.</li>
        <li>
          Fusions can chain: if two of your cards fuse into a new monster, that result can <b>then</b> fuse
          with a third card, and so on. The numbered list under each result (1, 2, 3&hellip;) shows the order
          you'd pick them in-game. Select 1 + 2 first to fuse, then select 3 to fuse with that result, and so on.
        </li>
        <li>Click a fusion here to send it to the Board — the cards it's made from get removed from your hand.</li>
      </ol>
    </fieldset>
  )
}

export default function FusionResults({ results, selectedCount, onResultClick }) {
  if (selectedCount < 2) {
    return <HowTo />
  }

  if (results.length === 0) {
    return (
      <p style={{ textAlign: 'center', fontStyle: 'italic', color: '#555', margin: '18px 0' }}>
        ~ none of these cards fuse together, sorry! ~
      </p>
    )
  }

  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(190px, 1fr))', gap: 12 }}>
      {results.map(({ resultCard, derivations }) => {
        const isFullCard = 'type' in resultCard || 'card_type' in resultCard
        const handleClick = onResultClick ? () => onResultClick({ resultCard, derivations }) : undefined
        return (
          <div key={resultCard.number}>
            {isFullCard ? (
              <CardTile card={resultCard} onClick={handleClick} />
            ) : (
              <div className="win95" style={{ cursor: handleClick ? 'pointer' : undefined }} onClick={handleClick}>
                <div className="win95-title">
                  <img src="/icons/shell32_2.ico" alt="" className="win95-title-icon" />
                  <span>{resultCard.name}</span>
                </div>
                <div className="win95-body" style={{ fontSize: 11 }}>
                  unknown card data
                </div>
              </div>
            )}
            <div
              style={{
                fontSize: 10,
                background: 'var(--panel-bg)',
                border: '2px outset var(--win-highlight)',
                borderTop: 'none',
                padding: '0 6px 6px',
              }}
            >
              <fieldset className="groupbox-95" style={{ margin: '4px 0 0' }}>
                <legend>&gt;&gt; fuse from</legend>
                {derivations.map((node, idx) => (
                  <Derivation key={idx} node={node} />
                ))}
              </fieldset>
            </div>
          </div>
        )
      })}
    </div>
  )
}

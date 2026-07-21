import { isMonster } from '../lib/cards'

const SPELL_TRAP_COLOR = {
  Magic: '#1a6b1a',
  Trap: '#8b1a1a',
  Ritual: '#1a3f8b',
  Equip: '#8b6b1a',
}

export default function CardTile({ card, onRemove, onClick }) {
  const monster = isMonster(card)

  return (
    <div className="win95" style={{ fontSize: 11, cursor: onClick ? 'pointer' : undefined }} onClick={onClick}>
      <div className="win95-title" style={{ padding: '2px 4px 2px 6px' }}>
        <span style={{ display: 'flex', alignItems: 'center', overflow: 'hidden' }}>
          <img src="/icons/shell32_2.ico" alt="" className="win95-title-icon" />
          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }} title={card.name}>
            {card.name}
          </span>
        </span>
        {onRemove && (
          <span className="win95-title-controls">
            <span
              role="button"
              tabIndex={0}
              aria-label={`Remove ${card.name}`}
              onClick={(e) => {
                e.stopPropagation()
                onRemove(e)
              }}
              style={{ cursor: 'pointer' }}
            >
              &#10005;
            </span>
          </span>
        )}
      </div>
      <div className="win95-body" style={{ padding: '4px 6px 6px' }}>
        <fieldset className="groupbox-95" style={{ margin: 0 }}>
          <legend>Card Data</legend>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 11 }}>
            <tbody>
              <tr>
                <td style={{ padding: '1px 4px', fontWeight: 'bold', width: '46%' }}>Card&nbsp;#</td>
                <td style={{ padding: '1px 4px' }}>{String(card.number).padStart(3, '0')}</td>
              </tr>
              <tr style={{ background: '#e4dfcc' }}>
                <td style={{ padding: '1px 4px', fontWeight: 'bold' }}>{monster ? 'Type' : 'Card Type'}</td>
                <td
                  style={{
                    padding: '1px 4px',
                    color: monster ? undefined : SPELL_TRAP_COLOR[card.card_type],
                    fontWeight: monster ? undefined : 'bold',
                  }}
                >
                  {monster ? card.type : card.card_type}
                </td>
              </tr>
              {monster && (
                <tr>
                  <td style={{ padding: '1px 4px', fontWeight: 'bold' }}>ATK / DEF</td>
                  <td style={{ padding: '1px 4px' }}>
                    {card.atk} / {card.def}
                  </td>
                </tr>
              )}
              {monster && (
                <tr style={{ background: '#e4dfcc' }}>
                  <td style={{ padding: '1px 4px', fontWeight: 'bold' }}>Level</td>
                  <td style={{ padding: '1px 4px' }}>{'★'.repeat(card.level || 0)}</td>
                </tr>
              )}
            </tbody>
          </table>
        </fieldset>
      </div>
    </div>
  )
}

import { collectLeafCards, isLinearDerivation, linearLeaves } from '../lib/fusions'

function optionLabel(node) {
  const leaves = isLinearDerivation(node) ? linearLeaves(node) : collectLeafCards(node)
  return leaves.map((c) => (c.__source === 'board' ? `${c.name} (on board)` : c.name)).join(' + ')
}

export default function FusionChoiceModal({ choice, onCancel }) {
  if (!choice) return null

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(0,0,0,0.4)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 100,
      }}
      onMouseDown={onCancel}
    >
      <div className="win95" style={{ width: 340, maxWidth: '90vw' }} onMouseDown={(e) => e.stopPropagation()}>
        <div className="win95-title">
          <span style={{ display: 'flex', alignItems: 'center', overflow: 'hidden' }}>
            <img src="/icons/shell32_2.ico" alt="" className="win95-title-icon" />
            <span>Choose a Fusion</span>
          </span>
          <span className="win95-title-controls">
            <span role="button" tabIndex={0} aria-label="Cancel" onClick={onCancel} style={{ cursor: 'pointer' }}>
              &#10005;
            </span>
          </span>
        </div>
        <div className="win95-body">
          <p style={{ margin: '0 0 8px', fontSize: 12 }}>
            More than one way to fuse {choice.resultName} — pick one:
          </p>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            {choice.options.map((option, idx) => (
              <button
                key={idx}
                type="button"
                className="btn-95"
                style={{ textAlign: 'left' }}
                onClick={() => choice.onChoose(option)}
              >
                {optionLabel(option.node)}
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}

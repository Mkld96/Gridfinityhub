import './PreviewBinButton.css'

export default function PreviewBinButton({ disabled, active, onClick }) {
  return (
    <button
      type="button"
      className={`preview-bin-button${active ? ' preview-bin-button--active' : ''}`}
      disabled={disabled}
      onClick={onClick}
    >
      {active ? 'Hide bin preview' : 'Preview bin'}
    </button>
  )
}

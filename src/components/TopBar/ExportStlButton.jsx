import './ExportStlButton.css'

export default function ExportStlButton({
  disabled,
  loading,
  label,
  onClick,
  feedback,
  feedbackTone = 'info',
}) {
  return (
    <div className="export-stl">
      <button
        type="button"
        className="export-stl__button"
        disabled={disabled}
        onClick={onClick}
        aria-busy={loading || undefined}
      >
        {label}
      </button>
      {feedback ? (
        <p
          className={`export-stl__feedback export-stl__feedback--${feedbackTone}`}
          role="status"
        >
          {feedback}
        </p>
      ) : null}
    </div>
  )
}

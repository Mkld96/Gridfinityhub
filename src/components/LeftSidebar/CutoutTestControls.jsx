import './CutoutTestControls.css'

export default function CutoutTestControls({
  disabled,
  loading,
  hasResult,
  showBooleanResult,
  errorMessage,
  infoMessage,
  onGenerate,
  onToggleView,
}) {
  const error =
    errorMessage && typeof errorMessage === 'object' ? errorMessage : null

  return (
    <div className="cutout-test">
      <button
        type="button"
        className="sidebar__action cutout-test__generate"
        disabled={disabled || loading}
        onClick={onGenerate}
      >
        {loading ? 'Generating cutout…' : 'Generate cutout test'}
      </button>
      <label className="cutout-test__toggle">
        <input
          type="checkbox"
          disabled={!hasResult || loading}
          checked={showBooleanResult}
          onChange={(event) => onToggleView(event.target.checked)}
        />
        <span>Show boolean result</span>
      </label>
      {loading ? (
        <p className="cutout-test__status" role="status">
          Running Manifold boolean in the background…
        </p>
      ) : null}
      {infoMessage ? (
        <p className="cutout-test__info" role="status">
          {infoMessage}
        </p>
      ) : null}
      {error?.primary ? (
        <div className="cutout-test__error-block" role="alert">
          <p className="cutout-test__error-primary">{error.primary}</p>
          {error.guidance ? (
            <p className="cutout-test__error-guidance">{error.guidance}</p>
          ) : null}
          {error.technicalDetails ? (
            <details className="cutout-test__error-details">
              <summary>Technical details</summary>
              <pre className="cutout-test__error-details-body">
                {error.technicalDetails}
              </pre>
            </details>
          ) : null}
        </div>
      ) : null}
    </div>
  )
}

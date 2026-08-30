import './WorkspaceCutoutStatus.css'

export default function WorkspaceCutoutStatus({ message, tone = 'info', error }) {
  if (!message && !error?.primary) {
    return null
  }

  return (
    <div
      className={`workspace-cutout-status workspace-cutout-status--${tone}`}
      role="status"
      aria-live="polite"
    >
      {message ? <span>{message}</span> : null}
      {error?.primary && !message ? (
        <>
          <span className="workspace-cutout-status__error">{error.primary}</span>
          {error.guidance ? (
            <span className="workspace-cutout-status__guidance">
              {error.guidance}
            </span>
          ) : null}
        </>
      ) : null}
    </div>
  )
}

import ExportStlButton from './ExportStlButton.jsx'
import './TopBar.css'

function GridfinityMark() {
  return (
    <svg
      className="top-bar__mark"
      width="24"
      height="24"
      viewBox="0 0 24 24"
      aria-hidden="true"
    >
      <rect x="3" y="3" width="8" height="8" rx="1" fill="currentColor" opacity="0.9" />
      <rect x="13" y="3" width="8" height="8" rx="1" fill="currentColor" opacity="0.5" />
      <rect x="3" y="13" width="8" height="8" rx="1" fill="currentColor" opacity="0.5" />
      <rect x="13" y="13" width="8" height="8" rx="1" fill="currentColor" opacity="0.35" />
    </svg>
  )
}

export default function TopBar({
  exportDisabled,
  exportLoading,
  exportLabel,
  exportFeedback,
  exportFeedbackTone,
  onExportStl,
}) {
  return (
    <header className="top-bar">
      <div className="top-bar__brand">
        <GridfinityMark />
        <span className="top-bar__name">GridfinityHub</span>
      </div>
      <div className="top-bar__actions">
        <ExportStlButton
          disabled={exportDisabled}
          loading={exportLoading}
          label={exportLabel}
          onClick={onExportStl}
          feedback={exportFeedback}
          feedbackTone={exportFeedbackTone}
        />
      </div>
    </header>
  )
}

import './WorkspacePreviewLegend.css'

export default function WorkspacePreviewLegend() {
  return (
    <div
      className="workspace-preview-legend"
      aria-label="Preview legend"
      role="note"
    >
      <div className="workspace-preview-legend__row">
        <span
          className="workspace-preview-legend__swatch workspace-preview-legend__swatch--model"
          aria-hidden
        />
        <span>Model</span>
      </div>
      <div className="workspace-preview-legend__row">
        <span
          className="workspace-preview-legend__swatch workspace-preview-legend__swatch--clearance"
          aria-hidden
        />
        <span>Clearance</span>
      </div>
    </div>
  )
}

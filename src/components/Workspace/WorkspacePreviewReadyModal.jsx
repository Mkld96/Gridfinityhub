import './WorkspacePreviewReadyModal.css'

function PreviewColorKey() {
  return (
    <ul className="workspace-preview-ready__key" aria-label="Preview colors">
      <li>
        <span
          className="workspace-preview-ready__swatch workspace-preview-ready__swatch--model"
          aria-hidden
        />
        <span>Blue: Uploaded STL</span>
      </li>
      <li>
        <span
          className="workspace-preview-ready__swatch workspace-preview-ready__swatch--clearance"
          aria-hidden
        />
        <span>Yellow: Clearance preview</span>
      </li>
    </ul>
  )
}

export default function WorkspacePreviewReadyModal({
  dimensionsMm,
  gridfinityRecommendation,
  onCreatePreview,
  onAdjustFirst,
}) {
  const gridLabel = gridfinityRecommendation
    ? `${gridfinityRecommendation.gridX} × ${gridfinityRecommendation.gridY}`
    : '—'

  return (
    <div className="workspace-modal-layer">
      <div className="workspace-modal-layer__scrim workspace-modal-layer__scrim--light" />
      <div
        className="workspace-modal workspace-preview-ready"
        role="dialog"
        aria-modal="true"
        aria-labelledby="workspace-preview-ready-title"
      >
        <h2 className="workspace-modal__title" id="workspace-preview-ready-title">
          Model ready
        </h2>
        <dl className="workspace-preview-ready__stats">
          <div className="workspace-preview-ready__stat">
            <dt>Model dimensions</dt>
            <dd>
              {dimensionsMm
                ? `${dimensionsMm.x} × ${dimensionsMm.y} × ${dimensionsMm.z} mm`
                : '—'}
            </dd>
          </div>
          <div className="workspace-preview-ready__stat">
            <dt>Recommended Gridfinity size</dt>
            <dd>{gridLabel}</dd>
          </div>
        </dl>
        <PreviewColorKey />
        <p className="workspace-preview-ready__note">
          Clearance adds extra space around the object so it can fit and be
          removed after printing.
        </p>
        <p className="workspace-preview-ready__note workspace-preview-ready__note--emphasis">
          The yellow shape is a visual preview only and is not a second model.
        </p>
        <button
          type="button"
          className="workspace-modal__primary"
          onClick={onCreatePreview}
        >
          Create preview
        </button>
        <button
          type="button"
          className="workspace-modal__secondary"
          onClick={onAdjustFirst}
        >
          Adjust model first
        </button>
      </div>
    </div>
  )
}

import './WorkspacePreviewReadyModal.css'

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
        <p className="workspace-modal__lede">
          Review the fit, then open the bin preview when you are ready.
        </p>
        <dl className="workspace-preview-ready__stats">
          <div className="workspace-preview-ready__stat">
            <dt>Size</dt>
            <dd>
              {dimensionsMm
                ? `${dimensionsMm.x} × ${dimensionsMm.y} × ${dimensionsMm.z} mm`
                : '—'}
            </dd>
          </div>
          <div className="workspace-preview-ready__stat">
            <dt>Recommended grid</dt>
            <dd>{gridLabel}</dd>
          </div>
        </dl>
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

import './ExportDetailsPopover.css'

export default function ExportDetailsPopover({ summary }) {
  if (!summary) {
    return (
      <p className="export-details-popover__empty">
        Upload a model to see export details.
      </p>
    )
  }

  return (
    <dl className="export-details-popover__list">
      <div className="export-details-popover__row">
        <dt>Grid</dt>
        <dd>{summary.gridLabel}</dd>
      </div>
      <div className="export-details-popover__row">
        <dt>Size</dt>
        <dd>{summary.sizeLabel}</dd>
      </div>
      <div className="export-details-popover__row">
        <dt>Cutout</dt>
        <dd>{summary.cutoutStatusLabel}</dd>
      </div>
      <div className="export-details-popover__row">
        <dt>Objects</dt>
        <dd>{summary.objectsLabel ?? '1'}</dd>
      </div>
      <div className="export-details-popover__row">
        <dt>Format</dt>
        <dd>{summary.formatLabel}</dd>
      </div>
      <div className="export-details-popover__row export-details-popover__row--filename">
        <dt>Filename</dt>
        <dd title={summary.filenameLabel}>{summary.filenameLabel}</dd>
      </div>
    </dl>
  )
}

import './ModelAnalysisStatus.css'

export default function ModelAnalysisStatus({ hasModel, binPreviewActive }) {
  if (!hasModel) {
    return (
      <p className="model-analysis-status model-analysis-status--idle">
        Waiting for an STL upload.
      </p>
    )
  }

  return (
    <ul className="model-analysis-status">
      <li className="model-analysis-status__item model-analysis-status__item--ok">
        Model loaded and oriented on the build plate
      </li>
      <li className="model-analysis-status__item model-analysis-status__item--ok">
        Measurements and grid suggestion updated
      </li>
      <li
        className={`model-analysis-status__item${
          binPreviewActive
            ? ' model-analysis-status__item--ok'
            : ' model-analysis-status__item--muted'
        }`}
      >
        {binPreviewActive
          ? 'Bin preview visible in workspace'
          : 'Bin preview off (visual only)'}
      </li>
    </ul>
  )
}

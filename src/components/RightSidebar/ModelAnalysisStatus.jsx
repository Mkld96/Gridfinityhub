import './ModelAnalysisStatus.css'

export default function ModelAnalysisStatus({ hasModel }) {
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
    </ul>
  )
}

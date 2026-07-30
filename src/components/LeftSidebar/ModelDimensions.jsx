import { formatMm } from '../../lib/gridfinity/formatMillimeters.js'
import './ModelDimensions.css'

export default function ModelDimensions({ dimensionsNumeric }) {
  if (!dimensionsNumeric) {
    return null
  }

  return (
    <dl className="model-dimensions">
      <div className="model-dimensions__row">
        <dt className="model-dimensions__label">X</dt>
        <dd className="model-dimensions__value">
          {formatMm(dimensionsNumeric.x)} mm
        </dd>
      </div>
      <div className="model-dimensions__row">
        <dt className="model-dimensions__label">Y</dt>
        <dd className="model-dimensions__value">
          {formatMm(dimensionsNumeric.y)} mm
        </dd>
      </div>
      <div className="model-dimensions__row">
        <dt className="model-dimensions__label">Z</dt>
        <dd className="model-dimensions__value">
          {formatMm(dimensionsNumeric.z)} mm
        </dd>
      </div>
    </dl>
  )
}

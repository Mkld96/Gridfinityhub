import './ModelDimensions.css'

export default function ModelDimensions({ dimensionsMm }) {
  if (!dimensionsMm) {
    return null
  }

  return (
    <dl className="model-dimensions">
      <div className="model-dimensions__row">
        <dt className="model-dimensions__label">X</dt>
        <dd className="model-dimensions__value">{dimensionsMm.x} mm</dd>
      </div>
      <div className="model-dimensions__row">
        <dt className="model-dimensions__label">Y</dt>
        <dd className="model-dimensions__value">{dimensionsMm.y} mm</dd>
      </div>
      <div className="model-dimensions__row">
        <dt className="model-dimensions__label">Z</dt>
        <dd className="model-dimensions__value">{dimensionsMm.z} mm</dd>
      </div>
    </dl>
  )
}

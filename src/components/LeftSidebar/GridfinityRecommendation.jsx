import { formatMm } from '../../lib/gridfinity/formatMillimeters.js'
import './GridfinityRecommendation.css'

export default function GridfinityRecommendation({ recommendation }) {
  if (!recommendation) {
    return (
      <p className="gridfinity-recommendation__placeholder">
        Upload a model to see a suggested grid size.
      </p>
    )
  }

  return (
    <div className="gridfinity-recommendation">
      <p className="gridfinity-recommendation__size">{recommendation.label}</p>
      <p className="gridfinity-recommendation__hint">
        Comfortable grid for the model footprint (X × Z):{' '}
        {formatMm(recommendation.clearanceMm)} mm fit clearance plus{' '}
        {formatMm(recommendation.usabilityBufferMm)} mm usability room on each
        axis, in {formatMm(recommendation.gridUnitMm)} mm cells.
      </p>
    </div>
  )
}

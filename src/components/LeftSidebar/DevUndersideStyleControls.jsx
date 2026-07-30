import './DevUndersideStyleControls.css'
import { EXTERIOR_FOOTPRINT_PROFILES } from '../../lib/gridfinity/blankBody/binExteriorFootprint.js'
import {
  UNDERSIDE_HEIGHT_SCALE_OPTIONS,
  UNDERSIDE_VERTICAL_DISTRIBUTION_OPTIONS,
} from '../../lib/gridfinity/blankBody/undersideHeightScale.js'
import { SLOPE_INSET_PER_SIDE_OPTIONS } from '../../lib/gridfinity/blankBody/undersideSlopeInset.js'

const UNDERSIDE_OPTIONS = [
  { id: 'simple', label: 'Simple underside' },
  { id: 'detailed', label: 'Detailed underside' },
]

const FOOTPRINT_OPTIONS = [
  { id: EXTERIOR_FOOTPRINT_PROFILES.roundedRectangle, label: 'Standard rounded rectangle' },
  { id: EXTERIOR_FOOTPRINT_PROFILES.squircleN4, label: 'Squircle n=4' },
  { id: EXTERIOR_FOOTPRINT_PROFILES.squircleN5, label: 'Squircle n=5' },
]

export default function DevUndersideStyleControls({
  value,
  disabled,
  onChange,
  exteriorFootprintProfile,
  onExteriorFootprintProfileChange,
  undersideHeightScale,
  onUndersideHeightScaleChange,
  undersideVerticalDistribution,
  onUndersideVerticalDistributionChange,
  slopeInsetPerSide,
  onSlopeInsetPerSideChange,
  flushDiagnostics,
}) {
  return (
    <div className="dev-underside-style">
      <p className="dev-underside-style__label">Dev underside style</p>
      <div className="dev-underside-style__options" role="radiogroup" aria-label="Underside style">
        {UNDERSIDE_OPTIONS.map((option) => (
          <label key={option.id} className="dev-underside-style__option">
            <input
              type="radio"
              name="dev-underside-style"
              value={option.id}
              checked={value === option.id}
              disabled={disabled}
              onChange={() => onChange(option.id)}
            />
            <span>{option.label}</span>
          </label>
        ))}
      </div>

      {value === 'detailed' ? (
        <>
          <p className="dev-underside-style__label">Dev underside height scale</p>
          <div
            className="dev-underside-style__options"
            role="radiogroup"
            aria-label="Underside vertical height scale"
          >
            {UNDERSIDE_HEIGHT_SCALE_OPTIONS.map((scale) => (
              <label key={scale} className="dev-underside-style__option">
                <input
                  type="radio"
                  name="dev-underside-height-scale"
                  value={scale}
                  checked={undersideHeightScale === scale}
                  disabled={disabled}
                  onChange={() => onUndersideHeightScaleChange(scale)}
                />
                <span>{scale.toFixed(2)}</span>
              </label>
            ))}
          </div>

          <p className="dev-underside-style__label">Dev vertical distribution</p>
          <div
            className="dev-underside-style__options dev-underside-style__options--stacked"
            role="radiogroup"
            aria-label="Underside vertical distribution"
          >
            {UNDERSIDE_VERTICAL_DISTRIBUTION_OPTIONS.map((option) => (
              <label key={option.id} className="dev-underside-style__option">
                <input
                  type="radio"
                  name="dev-underside-vertical-distribution"
                  value={option.id}
                  checked={undersideVerticalDistribution === option.id}
                  disabled={disabled}
                  onChange={() => onUndersideVerticalDistributionChange(option.id)}
                />
                <span>{option.label}</span>
              </label>
            ))}
          </div>

          <p className="dev-underside-style__label">Dev slope inset per side</p>
          <div
            className="dev-underside-style__options"
            role="radiogroup"
            aria-label="Slope horizontal inset per side"
          >
            {SLOPE_INSET_PER_SIDE_OPTIONS.map((inset) => (
              <label key={inset} className="dev-underside-style__option">
                <input
                  type="radio"
                  name="dev-slope-inset-per-side"
                  value={inset}
                  checked={slopeInsetPerSide === inset}
                  disabled={disabled}
                  onChange={() => onSlopeInsetPerSideChange(inset)}
                />
                <span>{inset.toFixed(1)} mm</span>
              </label>
            ))}
          </div>
        </>
      ) : null}

      <p className="dev-underside-style__label">Dev exterior footprint</p>
      <div
        className="dev-underside-style__options"
        role="radiogroup"
        aria-label="Exterior footprint profile"
      >
        {FOOTPRINT_OPTIONS.map((option) => (
          <label key={option.id} className="dev-underside-style__option">
            <input
              type="radio"
              name="dev-exterior-footprint"
              value={option.id}
              checked={exteriorFootprintProfile === option.id}
              disabled={disabled}
              onChange={() => onExteriorFootprintProfileChange(option.id)}
            />
            <span>{option.label}</span>
          </label>
        ))}
      </div>

      <p className="dev-underside-style__hint">
        Regenerates the cutout blank only. Grid, height, cutout, and camera stay unchanged.
      </p>
      {value === 'detailed' && flushDiagnostics ? (
        <UndersideFlushDiagnosticsPanel diagnostics={flushDiagnostics} />
      ) : null}
    </div>
  )
}

function formatMm(value) {
  if (value == null || !Number.isFinite(value)) {
    return '—'
  }
  return `${Number(value).toFixed(2)} mm`
}

function formatPercent(value) {
  if (value == null || !Number.isFinite(value)) {
    return '—'
  }
  return `${Number(value).toFixed(1)}%`
}

function formatDegrees(value) {
  if (value == null || !Number.isFinite(value)) {
    return '—'
  }
  return `${Number(value).toFixed(1)}°`
}

function UndersideFlushDiagnosticsPanel({ diagnostics }) {
  const insets = diagnostics.perSideInsets
  const corner = diagnostics.cornerRadii
  const wall = corner?.nominalCornerWallThicknessMm
  const layout = diagnostics.verticalLayout ?? diagnostics.sideProfile?.verticalLayout

  return (
    <div className="dev-underside-style__diagnostics" aria-label="Underside flush diagnostics">
      <p className="dev-underside-style__diagnostics-title">Flush connection</p>
      {layout ? (
        <>
          <p className="dev-underside-style__diagnostics-subtitle">Vertical layout</p>
          <dl className="dev-underside-style__diagnostics-list">
            <dt>Height scale</dt>
            <dd>{layout.heightScale?.toFixed(2) ?? '—'}</dd>
            <dt>Distribution</dt>
            <dd>{layout.verticalDistribution?.id ?? '—'}</dd>
            <dt>Total underside height</dt>
            <dd>{formatMm(layout.scaledTotalUndersideHeightMm)}</dd>
            <dt>Upper connection W × D</dt>
            <dd>
              {formatMm(layout.upperConnectionWidthMm)} ×{' '}
              {formatMm(layout.upperConnectionDepthMm)}
            </dd>
            <dt>Lower vertical W × D</dt>
            <dd>
              {formatMm(layout.lowerVerticalWidthMm)} ×{' '}
              {formatMm(layout.lowerVerticalDepthMm)}
            </dd>
            <dt>Inset per side</dt>
            <dd>{formatMm(layout.slopeInsetPerSideMm ?? layout.horizontalSlopeReachMm)}</dd>
            <dt>Lower vertical height</dt>
            <dd>
              {formatMm(layout.lowerVerticalHeightMm)}
              {layout.targetLowerVerticalHeightMm != null
                ? ` (target ${formatMm(layout.targetLowerVerticalHeightMm)})`
                : ''}
            </dd>
            <dt>Slope height</dt>
            <dd>
              {formatMm(layout.slopeHeightMm)}
              {layout.targetSlopeHeightMm != null
                ? ` (target ${formatMm(layout.targetSlopeHeightMm)})`
                : ''}
            </dd>
            <dt>Upper connection</dt>
            <dd>
              {formatMm(layout.upperConnectionHeightMm)}
              {layout.targetUpperConnectionHeightMm != null
                ? ` (target ${formatMm(layout.targetUpperConnectionHeightMm)})`
                : ''}
            </dd>
            <dt>Horizontal slope reach</dt>
            <dd>
              {formatMm(layout.horizontalSlopeReachMm)} (
              {formatMm(layout.slopeReachLowerWidthMm)} →{' '}
              {formatMm(layout.slopeReachUpperWidthMm)})
            </dd>
            <dt>Slope angle</dt>
            <dd>{formatDegrees(layout.slopeAngleDeg)}</dd>
            <dt>Body height</dt>
            <dd>{formatMm(layout.bodyHeightMm)}</dd>
            <dt>Underside / body</dt>
            <dd>{formatPercent(layout.undersidePercentOfBodyHeight)}</dd>
          </dl>
        </>
      ) : null}
      <dl className="dev-underside-style__diagnostics-list">
        <dt>Body outer W × D</dt>
        <dd>
          {formatMm(diagnostics.targetWidthMm ?? diagnostics.bodyOuterWidthMm)} ×{' '}
          {formatMm(diagnostics.targetDepthMm ?? diagnostics.bodyOuterDepthMm)}
        </dd>
        <dt>Upper connection W × D</dt>
        <dd>
          {formatMm(diagnostics.flushTransitionWidthMm)} ×{' '}
          {formatMm(diagnostics.flushTransitionDepthMm)}
        </dd>
        <dt>Remaining inset (L/R/F/B)</dt>
        <dd>
          {formatMm(insets?.leftInset)} / {formatMm(insets?.rightInset)} /{' '}
          {formatMm(insets?.frontInset)} / {formatMm(insets?.backInset)}
        </dd>
        <dt>Exterior profile</dt>
        <dd>{corner?.exteriorFootprintProfile ?? '—'}</dd>
        <dt>Squircle exponent</dt>
        <dd>{corner?.squircleExponent ?? '—'}</dd>
        <dt>Segments / quadrant</dt>
        <dd>{corner?.segmentsPerQuadrant ?? '—'}</dd>
        <dt>Flat-side wall (proxy)</dt>
        <dd>{formatMm(wall?.flatSideWallMm)}</dd>
        <dt>Corner bisector clearance</dt>
        <dd>{formatMm(wall?.cornerBisectorClearanceMm)}</dd>
        <dt>Flush tolerance</dt>
        <dd>{diagnostics.flushOk ? 'pass' : 'fail'}</dd>
        <dt>Lower foot outer radius</dt>
        <dd>{formatMm(corner?.lowerFootOuterRadiusMm)}</dd>
      </dl>
    </div>
  )
}

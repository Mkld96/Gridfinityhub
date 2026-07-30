import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Canvas, useThree } from '@react-three/fiber'
import { Edges, OrbitControls } from '@react-three/drei'
import * as THREE from 'three'
import { createBooleanCutoutGeometryFromManifold } from '../../../lib/booleanCutout/manifoldToThreeGeometry.js'
import { buildIsolatedPrototypeTopLipManifold } from '../../../lib/gridfinity/blankBody/dev/buildIsolatedPrototypeTopLipManifold.js'
import { buildPrototypeFullBinPreview } from '../../../lib/gridfinity/blankBody/dev/buildPrototypeFullBinPreview.js'
import { PROTOTYPE_LIP_PRESET_OPTIONS, OLD_SLIM_TOTAL_HEIGHT_MM } from '../../../lib/gridfinity/blankBody/dev/prototypeLipProfile.js'
import {
  computeFullBinCamera,
  computeFullBinCompareCamera,
  computeLipOnlyCamera,
  PROTOTYPE_BIN_COMPARE_GAP_MM,
  PROTOTYPE_BIN_GRID_OPTIONS,
  PROTOTYPE_BIN_HEIGHT_OPTIONS,
  PROTOTYPE_GRID_LIFT_MM,
  PROTOTYPE_PREVIEW_MODES,
} from '../../../lib/gridfinity/blankBody/dev/prototypeBinPreviewConfig.js'
import {
  GRIDFINITY_PREVIEW_ROTATION,
  GRIDFINITY_PREVIEW_SCALE,
  computePreviewCameraForBox,
  collectSceneTransformHierarchy,
} from '../../../lib/gridfinity/previewOrientation.js'
import {
  assertPrototypeBinWorldOrientation,
  logPrototypeWorldOrientation,
  measurePreviewRootWorldState,
  worldStateToBox3,
} from '../../../lib/gridfinity/blankBody/dev/prototypeFullBinWorldOrientation.js'
import './GridfinityLipPrototypeView.css'

const SCENE_BG = '#18191c'
const GRID_PITCH_MM = 42
const LIP_MATERIAL = {
  color: '#8f9eae',
  metalness: 0.12,
  roughness: 0.5,
}
const BIN_MATERIAL = {
  color: '#5c6d7a',
  metalness: 0.1,
  roughness: 0.58,
  flatShading: true,
  side: THREE.FrontSide,
}
const BIN_COMPARE_SLIM_MATERIAL = {
  color: '#6a8a9e',
  metalness: 0.1,
  roughness: 0.55,
}
const BIN_COMPARE_DEFAULT_MATERIAL = {
  color: '#5c6d7a',
  metalness: 0.1,
  roughness: 0.58,
}
const LIP_COMPONENT_MATERIALS = [
  { color: '#e85d8f', metalness: 0.08, roughness: 0.45, flatShading: true },
  { color: '#5da8e8', metalness: 0.08, roughness: 0.45, flatShading: true },
]
const LIP_COMBINED_DIAGNOSTIC_MATERIAL = {
  color: '#8f9eae',
  metalness: 0.1,
  roughness: 0.5,
  flatShading: true,
  opacity: 0.35,
  transparent: true,
}

function formatMm(value) {
  if (value == null || !Number.isFinite(value)) {
    return '—'
  }
  return `${Number(value).toFixed(2)} mm`
}

function LipPrototypeInfoPanel({ info }) {
  if (!info) {
    return null
  }

  const compareRows = info.comparePresets

  return (
    <aside className="gridfinity-lip-prototype__panel" aria-label="Lip prototype metrics">
      <h1>Gridfinity lip prototype</h1>
      <dl>
        <dt>Active preset</dt>
        <dd>{info.activePreset}</dd>

        <dt>Preview mode</dt>
        <dd>
          {info.previewMode}
          {info.comparePresets ? ' · compare slim + default' : ''}
        </dd>

        {info.gridSize ? (
          <>
            <dt>Grid size</dt>
            <dd>{info.gridSize}</dd>
            <dt>Bin wall height</dt>
            <dd>{formatMm(info.binHeightMm)}</dd>
          </>
        ) : null}

        {compareRows ? (
          compareRows.map((row) => (
            <ComparePresetBlock key={row.presetId} row={row} />
          ))
        ) : info.activePreset !== 'none' ? (
          <SinglePresetMetrics info={info} />
        ) : (
          <>
            <dt>Lip</dt>
            <dd>No lip geometry</dd>
          </>
        )}

        {info.componentDiagnostics ? (
          <LipComponentDiagnosticsPanel diagnostics={info.componentDiagnostics} />
        ) : null}

        {info.orientation ? (
          <OrientationMetrics
            orientation={info.orientation}
            worldState={info.worldState}
            orientationError={info.orientationError}
            liveDiagnostics={info.liveDiagnostics}
          />
        ) : null}

        {!compareRows ? (
          <dt>Mesh</dt>
        ) : (
          <dt>Assembly mesh</dt>
        )}
        <dd>
          {info.triangleCount} tris · {info.connectedComponentCount} lip comp ·{' '}
          {info.boundaryEdgeCount} boundary · {info.nonManifoldEdgeCount}{' '}
          non-manifold
        </dd>
      </dl>
    </aside>
  )
}

function SinglePresetMetrics({ info }) {
  return (
    <>
      <dt>Total lip height</dt>
      <dd>{formatMm(info.totalHeightMm)}</dd>

      <dt>Slope start / end (from bottom)</dt>
      <dd>
        {formatMm(info.slopeStartHeightMm)} → {formatMm(info.slopeEndHeightMm)}
        {info.slopeStartsAtTop ? ' · starts at top' : ''}
      </dd>

      <dt>Inner slope height</dt>
      <dd>{formatMm(info.innerSlopeHeightMm)}</dd>

      <dt>Lower vertical inner wall</dt>
      <dd>{formatMm(info.lowerVerticalInnerWallHeightMm)}</dd>

      <dt>Top inner opening (W × D)</dt>
      <dd>
        {formatMm(info.innerTopOpeningWidthMm)} × {formatMm(info.innerTopOpeningDepthMm)}
      </dd>

      <dt>Slope-end inner opening (W × D)</dt>
      <dd>
        {formatMm(info.innerSlopeEndOpeningWidthMm)} ×{' '}
        {formatMm(info.innerSlopeEndOpeningDepthMm)}
      </dd>

      <dt>Bottom inner opening (W × D)</dt>
      <dd>
        {formatMm(info.innerBottomOpeningWidthMm)} ×{' '}
        {formatMm(info.innerBottomOpeningDepthMm)}
      </dd>

      <dt>Slope expansion / side</dt>
      <dd>{formatMm(info.slopeExpansionPerSideMm ?? info.innerSlopeReachPerSideMm)}</dd>

      <dt>Visible ring thickness</dt>
      <dd>{formatMm(info.visibleLipThicknessMm)}</dd>

      <dt>Minimum wall thickness</dt>
      <dd>{formatMm(info.minimumMaterialThicknessMm)}</dd>
    </>
  )
}

function LipComponentDiagnosticsPanel({ diagnostics }) {
  if (!diagnostics) {
    return null
  }

  return (
    <>
      <dt>Lip components</dt>
      <dd>{diagnostics.componentCount ?? diagnostics.reports?.length ?? '—'}</dd>

      {diagnostics.classification ? (
        <>
          <dt>Classification</dt>
          <dd>
            {diagnostics.classification.code}: {diagnostics.classification.label}
          </dd>
          <dt>Classification reason</dt>
          <dd>{diagnostics.classification.reason}</dd>
        </>
      ) : null}

      {diagnostics.pairIntersection ? (
        <>
          <dt>Component intersection volume</dt>
          <dd>{formatMm(diagnostics.pairIntersection.volumeMm3)}</dd>
          <dt>Component intersection tris</dt>
          <dd>{diagnostics.pairIntersection.triangleCount}</dd>
        </>
      ) : null}

      {diagnostics.assemblyAudit ? (
        <>
          <dt>Assembly expression</dt>
          <dd>{diagnostics.assemblyAudit.expression}</dd>
        </>
      ) : null}

      {diagnostics.reports?.map((report) => (
        <LipComponentReportBlock key={report.index} report={report} />
      ))}
    </>
  )
}

function LipComponentReportBlock({ report }) {
  const bounds = report.bounds
  return (
    <>
      <dt>{`Component ${report.index}`}</dt>
      <dd>
        {report.triangleCount} tris · {formatMm(report.volumeMm3)} · Y{' '}
        {formatMm(report.minY)}–{formatMm(report.maxY)} · outer{' '}
        {formatMm(report.outerSpanX)}×{formatMm(report.outerSpanZ)}
      </dd>
      {bounds ? (
        <>
          <dt>{`Component ${report.index} bounds`}</dt>
          <dd>
            X[{formatMm(bounds.minX)}/{formatMm(bounds.maxX)}] Y[{formatMm(bounds.minY)}/
            {formatMm(bounds.maxY)}] Z[{formatMm(bounds.minZ)}/{formatMm(bounds.maxZ)}]
          </dd>
        </>
      ) : null}
    </>
  )
}

function OrientationMetrics({
  orientation,
  worldState,
  orientationError,
  liveDiagnostics,
}) {
  return (
    <>
      {orientationError ? (
        <>
          <dt>Orientation error</dt>
          <dd className="gridfinity-lip-prototype__orientation-error">{orientationError}</dd>
        </>
      ) : null}

      <dt>Orientation</dt>
      <dd>{orientation?.axisConvention ?? '—'}</dd>

      <dt>Production preview rotation</dt>
      <dd>
        [{orientation?.productionPreviewRotation?.map((v) => v.toFixed(3)).join(', ') ?? '—'}]
      </dd>

      <dt>Prototype preview rotation</dt>
      <dd>
        [{orientation?.prototypePreviewRotation?.map((v) => v.toFixed(3)).join(', ') ?? '—'}]
      </dd>

      <dt>Production preview scale</dt>
      <dd>
        [{orientation?.productionPreviewScale?.map((v) => v.toFixed(3)).join(', ') ?? '—'}]
      </dd>

      <dt>Prototype preview scale</dt>
      <dd>
        [{orientation?.prototypePreviewScale?.map((v) => v.toFixed(3)).join(', ') ?? '—'}]
      </dd>

      {worldState ? (
        <>
          <dt>Full-bin root rotation X/Y/Z</dt>
          <dd>
            [{worldState.rootRotation?.map((v) => v.toFixed(3)).join(', ')}]
          </dd>

          <dt>Full-bin world quaternion</dt>
          <dd>
            [{worldState.worldQuaternion?.map((v) => v.toFixed(3)).join(', ')}]
          </dd>

          <dt>Full-bin world scale</dt>
          <dd>[{worldState.rootScale?.map((v) => v.toFixed(3)).join(', ')}]</dd>

          <dt>World minY / maxY</dt>
          <dd>
            {formatMm(worldState.worldMinY)} / {formatMm(worldState.worldMaxY)}
          </dd>
        </>
      ) : null}

      {orientation?.featureAnchors ? (
        <>
          <dt>Lip anchor Y (green)</dt>
          <dd>{formatMm(orientation.featureAnchors.lip?.y)}</dd>
          <dt>Cavity opening Y (blue)</dt>
          <dd>{formatMm(orientation.featureAnchors.cavityOpening?.y)}</dd>
          <dt>Underside feet Y (red)</dt>
          <dd>{formatMm(orientation.featureAnchors.undersideFeet?.y)}</dd>
        </>
      ) : null}

      <dt>Camera up vector</dt>
      <dd>
        {liveDiagnostics?.cameraUp
          ? `[${liveDiagnostics.cameraUp.map((v) => v.toFixed(3)).join(', ')}]`
          : '—'}
      </dd>

      <dt>OrbitControls target</dt>
      <dd>
        {liveDiagnostics?.orbitTarget
          ? `[${liveDiagnostics.orbitTarget.map((v) => v.toFixed(2)).join(', ')}]`
          : '—'}
      </dd>

      <dt>Build plate visible</dt>
      <dd>{liveDiagnostics?.buildPlateVisible ? 'true' : 'false'}</dd>

      <dt>Underside min Y (feet)</dt>
      <dd>{formatMm(orientation?.undersideMinY)}</dd>

      {orientation?.binFloorY != null ? (
        <>
          <dt>Bin floor Y</dt>
          <dd>{formatMm(orientation.binFloorY)}</dd>
        </>
      ) : null}

      {orientation?.lipTopY != null ? (
        <>
          <dt>Lip top Y</dt>
          <dd>{formatMm(orientation.lipTopY)}</dd>
        </>
      ) : null}
    </>
  )
}

function ComparePresetBlock({ row }) {
  return (
    <>
      <dt>{row.label} lip</dt>
      <dd>
        h {formatMm(row.totalHeightMm)} · ring {formatMm(row.visibleLipThicknessMm)} · reach{' '}
        {formatMm(row.innerSlopeReachPerSideMm)}/side · top{' '}
        {formatMm(row.innerTopOpeningWidthMm)} · slope-end{' '}
        {formatMm(row.innerSlopeEndOpeningWidthMm)}
      </dd>
    </>
  )
}

function PrototypeComponentDiagnosticControls({
  componentCount,
  showComponent0,
  showComponent1,
  showCombinedLip,
  componentSeparationMm,
  disabled,
  onShowComponent0Change,
  onShowComponent1Change,
  onShowCombinedLipChange,
  onSeparationChange,
}) {
  if (!componentCount || componentCount < 2) {
    return null
  }

  return (
    <div className="gridfinity-lip-prototype__controls-wrap gridfinity-lip-prototype__controls-wrap--diagnostics">
      <div className="gridfinity-lip-prototype__controls" role="toolbar" aria-label="Lip component diagnostics">
        <button
          type="button"
          className={`gridfinity-lip-prototype__control${
            showComponent0 ? ' gridfinity-lip-prototype__control--active' : ''
          }`}
          disabled={disabled}
          onClick={() => onShowComponent0Change(!showComponent0)}
        >
          Show component 0
        </button>
        <button
          type="button"
          className={`gridfinity-lip-prototype__control${
            showComponent1 ? ' gridfinity-lip-prototype__control--active' : ''
          }`}
          disabled={disabled}
          onClick={() => onShowComponent1Change(!showComponent1)}
        >
          Show component 1
        </button>
        <button
          type="button"
          className={`gridfinity-lip-prototype__control${
            showCombinedLip ? ' gridfinity-lip-prototype__control--active' : ''
          }`}
          disabled={disabled}
          onClick={() => onShowCombinedLipChange(!showCombinedLip)}
        >
          Show combined lip
        </button>
      </div>
      <label className="gridfinity-lip-prototype__slider-wrap">
        <span>Component separation {componentSeparationMm.toFixed(1)} mm</span>
        <input
          type="range"
          min="0"
          max="30"
          step="0.5"
          value={componentSeparationMm}
          disabled={disabled}
          onChange={(event) => onSeparationChange(Number(event.target.value))}
        />
      </label>
    </div>
  )
}

function PrototypeLipComponentMeshes({
  componentMeshEntries,
  showComponent0,
  showComponent1,
  componentSeparationMm,
  previewMode,
}) {
  if (!componentMeshEntries?.length) {
    return null
  }

  const materialSide = previewMode === 'full-bin' ? THREE.FrontSide : THREE.DoubleSide

  return (
    <group name="prototype-lip-component-diagnostics">
      {componentMeshEntries.map((entry) => {
        const visible = entry.index === 0 ? showComponent0 : showComponent1
        if (!visible) {
          return null
        }

        const offsetX = entry.index === 0 ? -componentSeparationMm / 2 : componentSeparationMm / 2

        return (
          <mesh
            key={`lip-component-${entry.index}`}
            geometry={entry.geometry}
            position={[offsetX, 0, 0]}
            castShadow
            receiveShadow
          >
            <meshStandardMaterial
              {...LIP_COMPONENT_MATERIALS[entry.index % LIP_COMPONENT_MATERIALS.length]}
              side={materialSide}
            />
          </mesh>
        )
      })}
    </group>
  )
}

function PrototypeControlBar({
  presetId,
  previewMode,
  gridId,
  heightId,
  comparePresets,
  showBuildPlate,
  disabled,
  onPresetChange,
  onPreviewModeChange,
  onGridChange,
  onHeightChange,
  onCompareChange,
  onShowBuildPlateChange,
  onResetCamera,
}) {
  return (
    <div className="gridfinity-lip-prototype__controls-wrap">
      <div className="gridfinity-lip-prototype__controls" role="toolbar" aria-label="Lip preset">
        {PROTOTYPE_LIP_PRESET_OPTIONS.map((option) => (
          <button
            key={option.id}
            type="button"
            className={`gridfinity-lip-prototype__control${
              presetId === option.id ? ' gridfinity-lip-prototype__control--active' : ''
            }`}
            disabled={disabled || (comparePresets && previewMode === 'full-bin')}
            onClick={() => onPresetChange(option.id)}
          >
            {option.label}
          </button>
        ))}
      </div>
      <div className="gridfinity-lip-prototype__controls" role="toolbar" aria-label="Preview mode">
        {PROTOTYPE_PREVIEW_MODES.map((option) => (
          <button
            key={option.id}
            type="button"
            className={`gridfinity-lip-prototype__control${
              previewMode === option.id
                ? ' gridfinity-lip-prototype__control--active'
                : ''
            }`}
            disabled={disabled}
            onClick={() => onPreviewModeChange(option.id)}
          >
            {option.label}
          </button>
        ))}
      </div>
      {previewMode === 'full-bin' ? (
        <>
          <div className="gridfinity-lip-prototype__controls" role="toolbar" aria-label="Compare presets">
            <button
              type="button"
              className={`gridfinity-lip-prototype__control${
                comparePresets ? ' gridfinity-lip-prototype__control--active' : ''
              }`}
              disabled={disabled}
              onClick={() => onCompareChange(!comparePresets)}
            >
              Compare slim + default
            </button>
          </div>
          <div className="gridfinity-lip-prototype__controls" role="toolbar" aria-label="Grid size">
            {PROTOTYPE_BIN_GRID_OPTIONS.map((option) => (
              <button
                key={option.id}
                type="button"
                className={`gridfinity-lip-prototype__control${
                  gridId === option.id
                    ? ' gridfinity-lip-prototype__control--active'
                    : ''
                }`}
                disabled={disabled}
                onClick={() => onGridChange(option.id)}
              >
                {option.label}
              </button>
            ))}
          </div>
          <div className="gridfinity-lip-prototype__controls" role="toolbar" aria-label="Bin height">
            {PROTOTYPE_BIN_HEIGHT_OPTIONS.map((option) => (
              <button
                key={option.id}
                type="button"
                className={`gridfinity-lip-prototype__control${
                  heightId === option.id
                    ? ' gridfinity-lip-prototype__control--active'
                    : ''
                }`}
                disabled={disabled}
                onClick={() => onHeightChange(option.id)}
              >
                {option.label}
              </button>
            ))}
          </div>
          <div className="gridfinity-lip-prototype__controls" role="toolbar" aria-label="Prototype view">
            <button
              type="button"
              className={`gridfinity-lip-prototype__control${
                showBuildPlate ? ' gridfinity-lip-prototype__control--active' : ''
              }`}
              disabled={disabled}
              onClick={() => onShowBuildPlateChange(!showBuildPlate)}
            >
              Show build plate
            </button>
            <button
              type="button"
              className="gridfinity-lip-prototype__control"
              disabled={disabled}
              onClick={onResetCamera}
            >
              Reset prototype camera
            </button>
          </div>
        </>
      ) : null}
    </div>
  )
}

function PrototypeFeatureMarkers({ featureAnchors }) {
  if (!featureAnchors) {
    return null
  }

  const lip = featureAnchors.lip
  const cavity = featureAnchors.cavityOpening
  const feet = featureAnchors.undersideFeet
  const lipProfile = featureAnchors.lipProfileMarkers

  return (
    <group name="prototype-feature-markers">
      {lipProfile ? (
        <>
          {Number.isFinite(lipProfile.lipTop?.y) ? (
            <mesh position={[lipProfile.lipTop.x, lipProfile.lipTop.y, lipProfile.lipTop.z]}>
              <sphereGeometry args={[1.2, 16, 16]} />
              <meshBasicMaterial color="#4fd06a" />
            </mesh>
          ) : null}
          {Number.isFinite(lipProfile.innerSlopeEnd?.y) ? (
            <mesh
              position={[
                lipProfile.innerSlopeEnd.x,
                lipProfile.innerSlopeEnd.y,
                lipProfile.innerSlopeEnd.z,
              ]}
            >
              <sphereGeometry args={[1.0, 16, 16]} />
              <meshBasicMaterial color="#e8d44d" />
            </mesh>
          ) : null}
          {Number.isFinite(lipProfile.lipBottom?.y) ? (
            <mesh
              position={[lipProfile.lipBottom.x, lipProfile.lipBottom.y, lipProfile.lipBottom.z]}
            >
              <sphereGeometry args={[1.2, 16, 16]} />
              <meshBasicMaterial color="#e85d5d" />
            </mesh>
          ) : null}
        </>
      ) : null}
      {!lipProfile && Number.isFinite(lip?.y) ? (
        <mesh position={[lip.x, lip.y, lip.z]}>
          <sphereGeometry args={[1.2, 16, 16]} />
          <meshBasicMaterial color="#4fd06a" />
        </mesh>
      ) : null}
      {Number.isFinite(cavity?.y) ? (
        <mesh position={[cavity.x, cavity.y, cavity.z]}>
          <sphereGeometry args={[1.0, 16, 16]} />
          <meshBasicMaterial color="#5da8e8" />
        </mesh>
      ) : null}
      {Number.isFinite(feet?.y) ? (
        <mesh position={[feet.x, feet.y, feet.z]}>
          <sphereGeometry args={[1.2, 16, 16]} />
          <meshBasicMaterial color="#e85d5d" />
        </mesh>
      ) : null}
    </group>
  )
}

function PrototypePreviewRoot({
  meshes,
  previewMode,
  featureAnchors,
  componentMeshEntries,
  showComponent0,
  showComponent1,
  showCombinedLip,
  componentSeparationMm,
  onWorldState,
}) {
  const rootRef = useRef()

  useLayoutEffect(() => {
    if (!rootRef.current || (!meshes?.length && !componentMeshEntries?.length)) {
      return
    }

    rootRef.current.updateWorldMatrix(true, true)
    const hierarchy = collectSceneTransformHierarchy(rootRef.current)
    logPrototypeWorldOrientation('transform-hierarchy', hierarchy)

    const worldState = measurePreviewRootWorldState(rootRef.current)
    const orientationError = assertPrototypeBinWorldOrientation(featureAnchors, worldState)
    logPrototypeWorldOrientation('world-space', { worldState, featureAnchors })
    onWorldState?.(worldState, orientationError)
  }, [meshes, componentMeshEntries, previewMode, featureAnchors, onWorldState])

  if (!meshes?.length && !componentMeshEntries?.length) {
    return null
  }

  const materialSide = previewMode === 'full-bin' ? THREE.FrontSide : THREE.DoubleSide
  const [rx, ry, rz] = GRIDFINITY_PREVIEW_ROTATION
  const [sx, sy, sz] = GRIDFINITY_PREVIEW_SCALE

  return (
    <group
      ref={rootRef}
      name="prototype-full-bin-root"
      rotation={[rx, ry, rz]}
      scale={[sx, sy, sz]}
    >
      {meshes?.map((entry) =>
        showCombinedLip || !componentMeshEntries?.length ? (
          <mesh
            key={entry.key}
            geometry={entry.geometry}
            position={entry.position}
            castShadow
            receiveShadow
          >
            <meshStandardMaterial
              {...(componentMeshEntries?.length ? LIP_COMBINED_DIAGNOSTIC_MATERIAL : entry.material)}
              side={materialSide}
            />
            {!componentMeshEntries?.length ? <Edges color="#2a3340" threshold={10} /> : null}
          </mesh>
        ) : null,
      )}
      <PrototypeLipComponentMeshes
        componentMeshEntries={componentMeshEntries}
        showComponent0={showComponent0}
        showComponent1={showComponent1}
        componentSeparationMm={componentSeparationMm}
        previewMode={previewMode}
      />
      {previewMode === 'full-bin' || featureAnchors?.lipProfileMarkers ? (
        <PrototypeFeatureMarkers featureAnchors={featureAnchors} />
      ) : null}
    </group>
  )
}

function PrototypeCameraRig({
  cameraConfig,
  resetKey,
  worldState,
  onLiveDiagnostics,
  buildPlateVisible,
}) {
  const camera = useThree((state) => state.camera)
  const controls = useThree((state) => state.controls)
  const invalidate = useThree((state) => state.invalidate)
  const cameraConfigRef = useRef(cameraConfig)
  const worldStateRef = useRef(worldState)

  cameraConfigRef.current = cameraConfig
  worldStateRef.current = worldState

  useLayoutEffect(() => {
    if (!controls || !cameraConfigRef.current) {
      return
    }

    const worldBox = worldStateToBox3(worldStateRef.current)
    const config =
      worldBox && !worldBox.isEmpty()
        ? computePreviewCameraForBox(worldBox)
        : cameraConfigRef.current

    if (!config) {
      return
    }

    const [px, py, pz] = config.position
    const [tx, ty, tz] = config.target ?? [0, 0, 0]

    camera.up.set(0, 1, 0)
    camera.position.set(px, py, pz)
    camera.fov = config.fov ?? 45
    camera.near = config.near ?? 0.1
    camera.far = config.far ?? 600
    camera.updateProjectionMatrix()

    controls.target.set(tx, ty, tz)
    controls.minPolarAngle = 0
    controls.maxPolarAngle = Math.PI
    controls.update()
    invalidate()
  }, [resetKey, camera, controls, invalidate])

  useEffect(() => {
    if (!controls) {
      return undefined
    }

    const report = () => {
      onLiveDiagnostics?.({
        cameraUp: [camera.up.x, camera.up.y, camera.up.z],
        orbitTarget: [controls.target.x, controls.target.y, controls.target.z],
        buildPlateVisible,
      })
    }

    controls.addEventListener('change', report)
    report()

    return () => {
      controls.removeEventListener('change', report)
    }
  }, [controls, camera, onLiveDiagnostics, buildPlateVisible])

  return null
}

function buildComponentMeshEntries(componentDiagnostics, disposables) {
  if (!componentDiagnostics?.components?.length) {
    return []
  }

  return componentDiagnostics.components.map(({ report, plainMesh }) => {
    const geometry = createBooleanCutoutGeometryFromManifold(plainMesh).renderGeometry
    disposables.push(geometry)
    return {
      index: report.index,
      geometry,
      report,
    }
  })
}

function LipPrototypeSceneMesh({
  buildKey,
  onBuilt,
  onWorldState,
  componentMeshEntries,
  showComponent0,
  showComponent1,
  showCombinedLip,
  componentSeparationMm,
}) {
  const [meshes, setMeshes] = useState([])
  const [featureAnchors, setFeatureAnchors] = useState(null)
  const layoutRef = useRef(buildKey.layoutSignature)

  useEffect(() => {
    let cancelled = false
    const disposables = []

    const {
      presetId,
      previewMode,
      gridX,
      gridY,
      wallHeightMm,
      comparePresets,
      layoutSignature,
    } = buildKey

    const updateCamera = layoutRef.current !== layoutSignature
    layoutRef.current = layoutSignature

    ;(async () => {
      try {
        if (comparePresets && previewMode === 'full-bin') {
          const binArgs = { gridX, gridY, wallHeightMm }
          const [slimBuild, defaultBuild] = await Promise.all([
            buildPrototypeFullBinPreview({ presetId: 'slim', ...binArgs }),
            buildPrototypeFullBinPreview({ presetId: 'default', ...binArgs }),
          ])

          if (cancelled) {
            return
          }

          if (!slimBuild.lipValidation.topologyOk || !defaultBuild.lipValidation.topologyOk) {
            const message =
              slimBuild.error ??
              defaultBuild.error ??
              slimBuild.lipValidation?.integrationReport?.failureMessage ??
              defaultBuild.lipValidation?.integrationReport?.failureMessage ??
              'lip topology failed in compare mode'
            onBuilt?.({ ok: false, message })
            return
          }

          const widthMm = gridX * GRID_PITCH_MM
          const halfSep = widthMm / 2 + PROTOTYPE_BIN_COMPARE_GAP_MM / 2

          const slimGeo = createBooleanCutoutGeometryFromManifold(slimBuild.mesh).renderGeometry
          const defaultGeo = createBooleanCutoutGeometryFromManifold(
            defaultBuild.mesh,
          ).renderGeometry
          disposables.push(slimGeo, defaultGeo)

          setMeshes([
            {
              key: 'slim',
              geometry: slimGeo,
              position: [-halfSep, 0, 0],
              material: BIN_COMPARE_SLIM_MATERIAL,
            },
            {
              key: 'default',
              geometry: defaultGeo,
              position: [halfSep, 0, 0],
              material: BIN_COMPARE_DEFAULT_MATERIAL,
            },
          ])
          setFeatureAnchors(slimBuild.featureAnchors ?? slimBuild.infoPanel.featureAnchors ?? null)

          const totalHeightMm = slimBuild.infoPanel.binTotalHeightMm
          const camera = computeFullBinCompareCamera({
            widthMm,
            depthMm: gridY * GRID_PITCH_MM,
            totalHeightMm,
          })

          onBuilt?.({
            ok: true,
            updateCamera,
            camera,
            infoPanel: {
              activePreset: 'slim vs default',
              previewMode: 'full-bin',
              comparePresets: true,
              gridSize: `${gridX}×${gridY}`,
              binHeightMm: wallHeightMm,
              binTotalHeightMm: totalHeightMm,
              triangleCount:
                slimBuild.infoPanel.triangleCount + defaultBuild.infoPanel.triangleCount,
              connectedComponentCount: 2,
              boundaryEdgeCount: 0,
              nonManifoldEdgeCount: 0,
              compareRows: [
                {
                  presetId: 'slim',
                  label: 'Slim',
                  ...pickCompareMetrics(slimBuild.infoPanel),
                },
                {
                  presetId: 'default',
                  label: 'Default',
                  ...pickCompareMetrics(defaultBuild.infoPanel),
                },
              ],
              orientation: slimBuild.infoPanel.orientation,
            },
          })
          return
        }

        const build =
          previewMode === 'full-bin'
            ? await buildPrototypeFullBinPreview({
                presetId,
                gridX,
                gridY,
                wallHeightMm,
              })
            : await buildIsolatedPrototypeTopLipManifold({ presetId })

        if (cancelled) {
          return
        }

        if (previewMode === 'lip-only' && presetId === 'none') {
          setMeshes([])
          onBuilt?.({ ok: true, updateCamera, infoPanel: build.infoPanel, camera: null })
          return
        }

        if (previewMode === 'lip-only') {
          const componentMeshEntriesFromBuild = buildComponentMeshEntries(
            build.componentDiagnostics,
            disposables,
          )

          if (!build.validation.topologyOk) {
            if (build.mesh) {
              const converted = createBooleanCutoutGeometryFromManifold(build.mesh)
              disposables.push(converted.renderGeometry)
              setMeshes([
                {
                  key: 'single',
                  geometry: converted.renderGeometry,
                  position: [0, 0, 0],
                  material: LIP_MATERIAL,
                },
              ])
            } else {
              setMeshes([])
            }

            onBuilt?.({
              ok: false,
              updateCamera: true,
              message:
                build.validation.topologyFailure ??
                `lip topology: boundary=${build.summary?.boundaryEdgeCount} components=${build.connectedComponentCount}`,
              componentDiagnostics: build.componentDiagnostics ?? null,
              componentMeshEntries: componentMeshEntriesFromBuild,
              infoPanel: {
                ...build.infoPanel,
                componentDiagnostics: build.componentDiagnostics ?? null,
              },
              camera: computeLipOnlyCamera(
                build.infoPanel?.totalHeightMm ?? build.meta?.totalHeightMm ?? 3.1,
                build.meta?.centerY,
              ),
            })
            return
          }
        }

        if (previewMode === 'full-bin') {
          if (!build.mesh) {
            const componentMeshEntriesFromBuild = buildComponentMeshEntries(
              build.componentDiagnostics,
              disposables,
            )
            setMeshes([])
            setFeatureAnchors(null)
            onBuilt?.({
              ok: false,
              updateCamera: true,
              message: build.error ?? 'full-bin build failed',
              componentDiagnostics: build.componentDiagnostics ?? null,
              componentMeshEntries: componentMeshEntriesFromBuild,
              infoPanel: {
                activePreset: presetId,
                previewMode: 'full-bin',
                componentDiagnostics: build.componentDiagnostics ?? null,
              },
              camera: computeLipOnlyCamera(
                build.componentDiagnostics?.reports?.[0]?.maxY ?? 3.1,
              ),
            })
            return
          }

          if (presetId !== 'none' && !build.lipValidation?.topologyOk) {
            const componentMeshEntriesFromBuild = buildComponentMeshEntries(
              build.componentDiagnostics,
              disposables,
            )
            setMeshes([])
            setFeatureAnchors(null)
            onBuilt?.({
              ok: false,
              updateCamera: true,
              message:
                build.error ??
                build.lipValidation?.integrationReport?.failureMessage ??
                'lip topology failed on full bin',
              componentDiagnostics: build.componentDiagnostics ?? null,
              componentMeshEntries: componentMeshEntriesFromBuild,
              infoPanel: {
                activePreset: presetId,
                previewMode: 'full-bin',
                componentDiagnostics: build.componentDiagnostics ?? null,
              },
              camera: computeLipOnlyCamera(3.1),
            })
            return
          }
        }

        const converted = createBooleanCutoutGeometryFromManifold(build.mesh)
        disposables.push(converted.renderGeometry)
        setMeshes([
          {
            key: 'single',
            geometry: converted.renderGeometry,
            position: [0, 0, 0],
            material: previewMode === 'full-bin' ? BIN_MATERIAL : LIP_MATERIAL,
          },
        ])
        setFeatureAnchors(
          previewMode === 'full-bin'
            ? build.featureAnchors ?? build.infoPanel?.featureAnchors ?? null
            : build.meta?.lipProfileMarkers
              ? { lipProfileMarkers: build.meta.lipProfileMarkers }
              : null,
        )

        let camera = null
        if (previewMode === 'full-bin') {
          camera = computeFullBinCamera({
            widthMm: gridX * GRID_PITCH_MM,
            depthMm: gridY * GRID_PITCH_MM,
            totalHeightMm: build.infoPanel.binTotalHeightMm,
          })
        } else if (presetId !== 'none') {
          camera = computeLipOnlyCamera(
            build.infoPanel.totalHeightMm,
            build.infoPanel.orientation?.meshCenterY ?? build.meta?.centerY,
          )
        } else {
          camera = computeLipOnlyCamera(OLD_SLIM_TOTAL_HEIGHT_MM)
        }

        onBuilt?.({
          ok: true,
          updateCamera,
          infoPanel: {
            ...build.infoPanel,
            componentDiagnostics: build.componentDiagnostics ?? build.meta?.componentDiagnostics ?? null,
          },
          componentDiagnostics: build.componentDiagnostics ?? build.meta?.componentDiagnostics ?? null,
          camera,
        })
      } catch (error) {
        if (!cancelled) {
          onBuilt?.({
            ok: false,
            message: error instanceof Error ? error.message : 'build failed',
          })
        }
      }
    })()

    return () => {
      cancelled = true
      for (const geo of disposables) {
        geo?.dispose?.()
      }
    }
  }, [buildKey, onBuilt])

  return (
    <PrototypePreviewRoot
      meshes={meshes}
      previewMode={buildKey.previewMode}
      featureAnchors={featureAnchors}
      componentMeshEntries={componentMeshEntries}
      showComponent0={showComponent0}
      showComponent1={showComponent1}
      showCombinedLip={showCombinedLip}
      componentSeparationMm={componentSeparationMm}
      onWorldState={onWorldState}
    />
  )
}

function pickCompareMetrics(infoPanel) {
  return {
    totalHeightMm: infoPanel.totalHeightMm,
    visibleLipThicknessMm: infoPanel.visibleLipThicknessMm,
    innerSlopeReachPerSideMm: infoPanel.innerSlopeReachPerSideMm,
    innerTopOpeningWidthMm: infoPanel.innerTopOpeningWidthMm,
    innerSlopeEndOpeningWidthMm: infoPanel.innerSlopeEndOpeningWidthMm,
    minimumMaterialThicknessMm: infoPanel.minimumMaterialThicknessMm,
  }
}

/**
 * Dev-only lip / full-bin viewport. Enable with VITE_GRIDFINITY_LIP_PROTOTYPE=1.
 */
export default function GridfinityLipPrototypeView() {
  const [presetId, setPresetId] = useState('default')
  const [previewMode, setPreviewMode] = useState('full-bin')
  const [gridId, setGridId] = useState('1x1')
  const [heightId, setHeightId] = useState('medium')
  const [comparePresets, setComparePresets] = useState(false)
  const [showBuildPlate, setShowBuildPlate] = useState(false)
  const [infoPanel, setInfoPanel] = useState(null)
  const [cameraConfig, setCameraConfig] = useState(null)
  const [worldState, setWorldState] = useState(null)
  const [liveDiagnostics, setLiveDiagnostics] = useState(null)
  const [status, setStatus] = useState('loading')
  const [cameraResetKey, setCameraResetKey] = useState(0)
  const [componentMeshEntries, setComponentMeshEntries] = useState([])
  const [showComponent0, setShowComponent0] = useState(true)
  const [showComponent1, setShowComponent1] = useState(true)
  const [showCombinedLip, setShowCombinedLip] = useState(false)
  const [componentSeparationMm, setComponentSeparationMm] = useState(0)
  const frameAfterWorldStateRef = useRef(false)

  const grid = useMemo(
    () =>
      PROTOTYPE_BIN_GRID_OPTIONS.find((item) => item.id === gridId) ??
      PROTOTYPE_BIN_GRID_OPTIONS[0],
    [gridId],
  )

  const binHeight = useMemo(
    () =>
      PROTOTYPE_BIN_HEIGHT_OPTIONS.find((item) => item.id === heightId) ??
      PROTOTYPE_BIN_HEIGHT_OPTIONS[1],
    [heightId],
  )

  const layoutSignature = useMemo(
    () => [previewMode, gridId, heightId, comparePresets ? 'compare' : 'single'].join('|'),
    [previewMode, gridId, heightId, comparePresets],
  )

  const buildKey = useMemo(
    () => ({
      layoutSignature,
      presetId,
      previewMode,
      comparePresets,
      gridX: grid.gridX,
      gridY: grid.gridY,
      wallHeightMm: binHeight.wallHeightMm,
    }),
    [layoutSignature, presetId, previewMode, comparePresets, grid, binHeight],
  )

  const handleBuilt = useCallback((result) => {
    if (result.componentMeshEntries) {
      setComponentMeshEntries(result.componentMeshEntries)
    } else if (result.ok) {
      setComponentMeshEntries([])
    }

    if (result.ok) {
      setWorldState(null)
      setInfoPanel(result.infoPanel)
      if (result.updateCamera !== false && result.camera) {
        setCameraConfig(result.camera)
        frameAfterWorldStateRef.current = previewMode === 'full-bin'
        if (previewMode !== 'full-bin') {
          setCameraResetKey((key) => key + 1)
        }
      }
      setStatus('ready')
      return
    }

    if (result.infoPanel) {
      setInfoPanel(result.infoPanel)
    } else if (result.componentDiagnostics) {
      setInfoPanel({ componentDiagnostics: result.componentDiagnostics })
    } else {
      setInfoPanel(null)
    }

    setWorldState(null)
    if (result.updateCamera !== false && result.camera) {
      setCameraConfig(result.camera)
      setCameraResetKey((key) => key + 1)
    }
    setStatus(result.message ?? 'error')
  }, [previewMode])

  const handleWorldState = useCallback((nextWorldState, orientationError) => {
    setWorldState(nextWorldState)
    setInfoPanel((current) =>
      current
        ? {
            ...current,
            worldState: nextWorldState,
            orientationError,
          }
        : current,
    )

    if (frameAfterWorldStateRef.current && nextWorldState) {
      frameAfterWorldStateRef.current = false
      setCameraResetKey((key) => key + 1)
    }

    if (orientationError) {
      setStatus(orientationError)
    }
  }, [])

  const handleLiveDiagnostics = useCallback((nextLiveDiagnostics) => {
    setLiveDiagnostics(nextLiveDiagnostics)
    setInfoPanel((current) =>
      current
        ? {
            ...current,
            liveDiagnostics: nextLiveDiagnostics,
          }
        : current,
    )
  }, [])

  const handleResetCamera = useCallback(() => {
    setCameraResetKey((key) => key + 1)
  }, [])

  const resetLoading = useCallback(() => {
    setStatus('loading')
    setInfoPanel(null)
    setWorldState(null)
    setComponentMeshEntries([])
    frameAfterWorldStateRef.current = false
  }, [])

  const controlsResetKey = useMemo(
    () => [layoutSignature, presetId, comparePresets ? 'compare' : 'single'].join('|'),
    [layoutSignature, presetId, comparePresets],
  )

  const activeCamera =
    cameraConfig ??
    computeFullBinCamera({
      widthMm: grid.gridX * GRID_PITCH_MM,
      depthMm: grid.gridY * GRID_PITCH_MM,
      totalHeightMm: 31.1,
    })

  return (
    <div className="gridfinity-lip-prototype">
      <PrototypeControlBar
        presetId={presetId}
        previewMode={previewMode}
        gridId={gridId}
        heightId={heightId}
        comparePresets={comparePresets}
        showBuildPlate={showBuildPlate}
        disabled={status === 'loading'}
        onPresetChange={(id) => {
          setPresetId(id)
          resetLoading()
        }}
        onPreviewModeChange={(id) => {
          setPreviewMode(id)
          if (id !== 'full-bin') {
            setComparePresets(false)
            setShowBuildPlate(false)
          }
          resetLoading()
        }}
        onGridChange={(id) => {
          setGridId(id)
          resetLoading()
        }}
        onHeightChange={(id) => {
          setHeightId(id)
          resetLoading()
        }}
        onCompareChange={(enabled) => {
          setComparePresets(enabled)
          resetLoading()
        }}
        onShowBuildPlateChange={setShowBuildPlate}
        onResetCamera={handleResetCamera}
      />
      <PrototypeComponentDiagnosticControls
        componentCount={infoPanel?.componentDiagnostics?.componentCount}
        showComponent0={showComponent0}
        showComponent1={showComponent1}
        showCombinedLip={showCombinedLip}
        componentSeparationMm={componentSeparationMm}
        disabled={status === 'loading'}
        onShowComponent0Change={setShowComponent0}
        onShowComponent1Change={setShowComponent1}
        onShowCombinedLipChange={setShowCombinedLip}
        onSeparationChange={setComponentSeparationMm}
      />
      <LipPrototypeInfoPanel info={infoPanel} />
      {status !== 'ready' ? (
        <p
          className={`gridfinity-lip-prototype__status${
            status === 'loading' ? '' : ' gridfinity-lip-prototype__status--error'
          }`}
        >
          {status === 'loading' ? 'Building Manifold preview…' : status}
        </p>
      ) : null}
      <Canvas
        camera={{
          position: activeCamera.position,
          fov: activeCamera.fov,
          near: 0.1,
          far: activeCamera.far ?? 600,
        }}
      >
        <color attach="background" args={[SCENE_BG]} />
        <ambientLight intensity={0.5} />
        <directionalLight position={[30, 50, 20]} intensity={1.1} />
        <directionalLight position={[-25, 15, -30]} intensity={0.35} />
        {(previewMode !== 'full-bin' || showBuildPlate) ? (
          <gridHelper
            args={[
              activeCamera.gridHelperSize ?? 80,
              activeCamera.gridDivisions ?? 16,
              '#3a3f48',
              '#2a2e35',
            ]}
            position={[0, PROTOTYPE_GRID_LIFT_MM, 0]}
          />
        ) : null}
        <PrototypeCameraRig
          cameraConfig={activeCamera}
          resetKey={cameraResetKey}
          worldState={previewMode === 'full-bin' ? worldState : null}
          onLiveDiagnostics={handleLiveDiagnostics}
          buildPlateVisible={previewMode === 'full-bin' && showBuildPlate}
        />
        <LipPrototypeSceneMesh
          buildKey={buildKey}
          onBuilt={handleBuilt}
          onWorldState={previewMode === 'full-bin' ? handleWorldState : undefined}
          componentMeshEntries={componentMeshEntries}
          showComponent0={showComponent0}
          showComponent1={showComponent1}
          showCombinedLip={showCombinedLip}
          componentSeparationMm={componentSeparationMm}
        />
        <OrbitControls
          key={controlsResetKey}
          makeDefault
          target={activeCamera.target ?? [0, 0, 0]}
          enableDamping
          dampingFactor={0.08}
          enablePan
          minPolarAngle={0}
          maxPolarAngle={Math.PI}
        />
      </Canvas>
    </div>
  )
}

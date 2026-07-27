import { useCallback, useEffect, useMemo, useState } from 'react'
import { Canvas } from '@react-three/fiber'
import { Edges, OrbitControls } from '@react-three/drei'
import { createBooleanCutoutGeometryFromManifold } from '../../../lib/booleanCutout/manifoldToThreeGeometry.js'
import {
  buildIsolatedPrototypeFootGrid,
  computePrototypeCameraForGrid,
} from '../../../lib/gridfinity/blankBody/dev/buildIsolatedPrototypeFootGrid.js'
import { PROTOTYPE_FOOT_LAYOUT_PRESETS } from '../../../lib/gridfinity/blankBody/dev/prototypeFootGridLayout.js'
import { formatBounds } from '../../../lib/gridfinity/blankBody/manifoldMeshBounds.js'
import './GridfinityFootPrototypeView.css'

const SCENE_BG = '#18191c'
const FOOT_MATERIAL = {
  color: '#6b8cae',
  metalness: 0.15,
  roughness: 0.55,
}

function formatMm(value) {
  if (value == null || !Number.isFinite(value)) {
    return '—'
  }
  return `${Number(value).toFixed(2)} mm`
}

function PrototypeInfoPanel({ info }) {
  if (!info) {
    return null
  }

  return (
    <aside className="gridfinity-foot-prototype__panel" aria-label="Foot prototype metrics">
      <h1>Gridfinity foot prototype · {info.layoutKey}</h1>
      <dl>
        <dt>Grid</dt>
        <dd>
          {info.gridX}×{info.gridY} · pitch {formatMm(info.pitchMm)} · feet{' '}
          {info.generatedFootCount}/{info.expectedFootCount}
        </dd>

        <dt>Nearest neighbor gap</dt>
        <dd>{formatMm(info.minNeighborGapMm)}</dd>

        <dt>Cell boundary</dt>
        <dd>
          {info.anyFootCrossesCellBoundary
            ? 'One or more feet exceed cell'
            : 'All feet inside cells'}
        </dd>

        <dt>Foot centers (col, row → X, Z)</dt>
        <dd>
          <ul className="gridfinity-foot-prototype__foot-list">
            {(info.footSummaries ?? []).map((foot) => (
              <li key={`${foot.column}-${foot.row}`}>
                ({foot.column}, {foot.row}) → ({foot.centerX.toFixed(1)},{' '}
                {foot.centerZ.toFixed(1)})
              </li>
            ))}
          </ul>
        </dd>

        <dt>Width sequence (each foot)</dt>
        <dd>
          {(info.visibleWidthSequence ?? [])
            .map((w) => formatMm(w))
            .join(' → ')}
        </dd>

        <dt>Scene</dt>
        <dd>
          {info.sceneComponentCount} foot mesh(es) · {info.totalTriangleCount} tris
          total
          {info.includeNeck ? ' · neck on' : ' · visible only'}
        </dd>

        <dt>Cell</dt>
        <dd>{formatMm(info.pitchMm)} pitch per foot</dd>
      </dl>
    </aside>
  )
}

function PrototypeLayoutControls({ layoutId, onLayoutChange, disabled }) {
  return (
    <div className="gridfinity-foot-prototype__controls" role="toolbar" aria-label="Grid layout">
      {PROTOTYPE_FOOT_LAYOUT_PRESETS.map((preset) => (
        <button
          key={preset.id}
          type="button"
          className={`gridfinity-foot-prototype__control${
            layoutId === preset.id ? ' gridfinity-foot-prototype__control--active' : ''
          }`}
          disabled={disabled}
          onClick={() => onLayoutChange(preset.id)}
        >
          {preset.label}
        </button>
      ))}
    </div>
  )
}

function PrototypeFootMeshes({ gridX, gridY, onBuilt }) {
  const [geometries, setGeometries] = useState([])

  useEffect(() => {
    let cancelled = false
    const disposables = []

    ;(async () => {
      try {
        const build = await buildIsolatedPrototypeFootGrid({
          gridX,
          gridY,
          includeNeck: false,
        })

        if (cancelled) {
          return
        }

        for (const foot of build.feet) {
          if (foot.connectedComponentCount !== 1) {
            onBuilt?.({
              ok: false,
              message: `foot (${foot.column},${foot.row}): expected 1 component, got ${foot.connectedComponentCount}`,
            })
            return
          }
          if (foot.summary.boundaryEdgeCount !== 0) {
            onBuilt?.({
              ok: false,
              message: `foot (${foot.column},${foot.row}): boundary=${foot.summary.boundaryEdgeCount}`,
            })
            return
          }
          if (foot.summary.nonManifoldEdgeCount !== 0) {
            onBuilt?.({
              ok: false,
              message: `foot (${foot.column},${foot.row}): non-manifold=${foot.summary.nonManifoldEdgeCount}`,
            })
            return
          }
        }

        if (!build.validation.countMatches) {
          onBuilt?.({
            ok: false,
            message: `foot count ${build.validation.generatedFootCount} != ${build.validation.expectedFootCount}`,
          })
          return
        }

        if (build.validation.anyFootCrossesCellBoundary) {
          onBuilt?.({
            ok: false,
            message: 'one or more feet cross a cell boundary',
          })
          return
        }

        const converted = build.feet.map((foot) => {
          const { renderGeometry } = createBooleanCutoutGeometryFromManifold(
            foot.mesh,
          )
          disposables.push(renderGeometry)
          return renderGeometry
        })

        for (const foot of build.validation.footSummaries) {
          console.info(
            `[Gridfinity foot prototype bbox] col=${foot.column} row=${foot.row}`,
            formatBounds(foot.bounds),
          )
        }

        setGeometries(converted)
        onBuilt?.({ ok: true, infoPanel: build.infoPanel })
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
      for (const geometry of disposables) {
        geometry.dispose?.()
      }
    }
  }, [gridX, gridY, onBuilt])

  return (
    <>
      {geometries.map((geometry, index) => (
        <mesh key={`foot-${index}`} geometry={geometry} castShadow receiveShadow>
          <meshStandardMaterial {...FOOT_MATERIAL} />
          <Edges color="#2a3340" threshold={12} />
        </mesh>
      ))}
    </>
  )
}

/**
 * Dev-only viewport: repeated Gridfinity feet on a 42 mm grid.
 * Enable with VITE_GRIDFINITY_FOOT_PROTOTYPE=1 (see src/main.jsx).
 */
export default function GridfinityFootPrototypeView() {
  const [layoutId, setLayoutId] = useState('1x1')
  const [infoPanel, setInfoPanel] = useState(null)
  const [status, setStatus] = useState('loading')

  const preset = useMemo(
    () =>
      PROTOTYPE_FOOT_LAYOUT_PRESETS.find((item) => item.id === layoutId) ??
      PROTOTYPE_FOOT_LAYOUT_PRESETS[0],
    [layoutId],
  )

  const camera = useMemo(
    () => computePrototypeCameraForGrid(preset.gridX, preset.gridY),
    [preset.gridX, preset.gridY],
  )

  const handleBuilt = useCallback((result) => {
    if (result.ok) {
      setInfoPanel(result.infoPanel)
      setStatus('ready')
    } else {
      setInfoPanel(null)
      setStatus(result.message ?? 'error')
    }
  }, [])

  const handleLayoutChange = useCallback((nextLayoutId) => {
    setLayoutId(nextLayoutId)
    setStatus('loading')
    setInfoPanel(null)
  }, [])

  return (
    <div className="gridfinity-foot-prototype">
      <PrototypeLayoutControls
        layoutId={layoutId}
        onLayoutChange={handleLayoutChange}
        disabled={status === 'loading'}
      />
      <PrototypeInfoPanel info={infoPanel} />
      {status !== 'ready' ? (
        <p
          className={`gridfinity-foot-prototype__status${
            status === 'loading' ? '' : ' gridfinity-foot-prototype__status--error'
          }`}
        >
          {status === 'loading' ? 'Building Manifold feet…' : status}
        </p>
      ) : null}
      <Canvas
        camera={{
          position: camera.position,
          fov: camera.fov,
          near: 0.1,
          far: 800,
        }}
      >
        <color attach="background" args={[SCENE_BG]} />
        <ambientLight intensity={0.45} />
        <directionalLight position={[40, 60, 30]} intensity={1.1} />
        <gridHelper
          args={[camera.gridHelperSize, camera.gridDivisions, '#3a3f48', '#2a2e35']}
          position={[0, -0.01, 0]}
        />
        <PrototypeFootMeshes
          key={`${preset.gridX}x${preset.gridY}`}
          gridX={preset.gridX}
          gridY={preset.gridY}
          onBuilt={handleBuilt}
        />
        <OrbitControls makeDefault target={camera.target} />
      </Canvas>
    </div>
  )
}

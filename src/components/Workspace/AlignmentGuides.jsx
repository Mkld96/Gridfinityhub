import { useEffect, useMemo, useState } from 'react'
import { Html } from '@react-three/drei'
import * as THREE from 'three'
import {
  getLiveAlignmentGuides,
  onLiveAlignmentGuidesChange,
} from '../../lib/cutoutObjects/alignmentSnap.js'

const GUIDE_COLOR = '#5b9fd8'

function noopRaycast() {}

function midpoint(start, end) {
  return [
    (start[0] + end[0]) / 2,
    (start[1] + end[1]) / 2,
    (start[2] + end[2]) / 2,
  ]
}

/**
 * Temporary editor-only alignment guides. Never exported.
 */
export default function AlignmentGuides() {
  const [guides, setGuides] = useState(() => getLiveAlignmentGuides())

  useEffect(() => onLiveAlignmentGuidesChange(() => {
    setGuides(getLiveAlignmentGuides())
  }), [])

  const geometries = useMemo(() => {
    if (!guides?.length) {
      return []
    }
    return guides
      .filter((guide) => guide.type !== 'summary')
      .map((guide) => {
        const geometry = new THREE.BufferGeometry().setFromPoints([
          new THREE.Vector3(...guide.start),
          new THREE.Vector3(...guide.end),
        ])
        return { guide, geometry }
      })
  }, [guides])

  const summaryGuides = useMemo(
    () => (guides ?? []).filter((guide) => guide.type === 'summary'),
    [guides],
  )

  useEffect(() => {
    return () => {
      for (const entry of geometries) {
        entry.geometry.dispose()
      }
    }
  }, [geometries])

  if (!geometries.length && !summaryGuides.length) {
    return null
  }

  return (
    <group name="alignment-guides" raycast={noopRaycast}>
      {geometries.map(({ guide, geometry }) => {
        const mid = midpoint(guide.start, guide.end)
        return (
          <group key={`${guide.type ?? 'line'}-${guide.axis}-${guide.label}-${mid.join(',')}`}>
            <line geometry={geometry} raycast={noopRaycast}>
              <lineBasicMaterial
                color={GUIDE_COLOR}
                transparent
                opacity={0.85}
                depthTest={false}
              />
            </line>
            {guide.type === 'gap' ? (
              <Html position={mid} center style={{ pointerEvents: 'none' }}>
                <div
                  style={{
                    padding: '1px 5px',
                    borderRadius: 3,
                    background: 'rgba(20, 28, 40, 0.72)',
                    color: '#d7e6f5',
                    fontSize: 10,
                    whiteSpace: 'nowrap',
                    border: '1px solid rgba(91, 159, 216, 0.45)',
                  }}
                >
                  {guide.label}
                </div>
              </Html>
            ) : null}
          </group>
        )
      })}
      {summaryGuides.map((guide) => {
        const mid = midpoint(guide.start, guide.end)
        return (
          <Html
            key={`summary-${guide.axis}-${guide.label}-${mid.join(',')}`}
            position={mid}
            center
            style={{ pointerEvents: 'none' }}
          >
            <div
              style={{
                padding: '2px 6px',
                borderRadius: 3,
                background: 'rgba(20, 28, 40, 0.82)',
                color: '#e8f2fb',
                fontSize: 11,
                fontWeight: 600,
                whiteSpace: 'nowrap',
                border: '1px solid rgba(91, 159, 216, 0.55)',
              }}
            >
              {guide.label}
            </div>
          </Html>
        )
      })}
    </group>
  )
}

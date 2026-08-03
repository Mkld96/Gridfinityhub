import * as THREE from 'three'
import { countGeometryTriangles } from './prepareBooleanCutoutExportGeometry.js'

/** Minimum triangle area (mm²) for optional sliver reporting only — never used to drop faces. */
export const MIN_EXPORT_TRIANGLE_AREA_MM2 = 1e-10

/**
 * @typedef {object} ExportGeometryInspection
 * @property {boolean} ok
 * @property {number} triangleCount
 * @property {number} vertexCount
 * @property {boolean} indexed
 * @property {number} indexCount
 * @property {number} nonFiniteVertexCount
 * @property {number} invalidIndexCount
 * @property {number} repeatedIndexTriangleCount
 * @property {number} degenerateTriangleCount
 * @property {boolean} boundsValid
 * @property {boolean|null} manifoldValid
 * @property {string[]} reasons
 */

/**
 * Strict mesh inspection before STL export. Does not log geometry arrays.
 */
export function inspectExportMeshGeometry(geometry) {
  const reasons = []
  const position = geometry?.getAttribute?.('position') ?? null
  const index = geometry?.getIndex?.() ?? null
  const indexed = Boolean(index)

  if (!position) {
    return buildInspection({
      ok: false,
      reasons: ['missing-position-attribute'],
      indexed,
      manifoldValid: null,
    })
  }

  const vertexCount = position.count
  const indexCount = index?.count ?? 0
  let nonFiniteVertexCount = 0
  for (let i = 0; i < position.count * 3; i += 1) {
    if (!Number.isFinite(position.array[i])) {
      nonFiniteVertexCount += 1
    }
  }
  if (nonFiniteVertexCount > 0) {
    reasons.push('non-finite-coordinates')
  }

  let triangleCount = 0
  let invalidIndexCount = 0
  let repeatedIndexTriangleCount = 0
  let degenerateTriangleCount = 0

  const inspectTriangle = (i0, i1, i2) => {
    triangleCount += 1
    if (i0 < 0 || i1 < 0 || i2 < 0 || i0 >= vertexCount || i1 >= vertexCount || i2 >= vertexCount) {
      invalidIndexCount += 1
      return
    }
    if (!Number.isInteger(i0) || !Number.isInteger(i1) || !Number.isInteger(i2)) {
      invalidIndexCount += 1
      return
    }
    if (i0 === i1 || i1 === i2 || i0 === i2) {
      repeatedIndexTriangleCount += 1
      degenerateTriangleCount += 1
    }
  }

  if (index) {
    if (index.count % 3 !== 0) {
      reasons.push('index-count-not-divisible-by-three')
    }
    for (let i = 0; i + 2 < index.count; i += 3) {
      inspectTriangle(index.getX(i), index.getX(i + 1), index.getX(i + 2))
    }
  } else {
    if (position.count % 3 !== 0) {
      reasons.push('position-count-not-divisible-by-three')
    }
    for (let i = 0; i + 2 < position.count; i += 3) {
      inspectTriangle(i, i + 1, i + 2)
    }
  }

  if (triangleCount <= 0) {
    reasons.push('no-triangles')
  }

  geometry.computeBoundingBox()
  const boundsValid = Boolean(
    geometry.boundingBox &&
      !geometry.boundingBox.isEmpty() &&
      Number.isFinite(geometry.boundingBox.min.x) &&
      Number.isFinite(geometry.boundingBox.max.x),
  )
  if (!boundsValid) {
    reasons.push('invalid-bounds')
  }

  const ok =
    reasons.length === 0 &&
    nonFiniteVertexCount === 0 &&
    invalidIndexCount === 0 &&
    repeatedIndexTriangleCount === 0 &&
    degenerateTriangleCount === 0 &&
    triangleCount > 0 &&
    boundsValid

  return buildInspection({
    ok,
    triangleCount,
    vertexCount,
    indexed,
    indexCount,
    nonFiniteVertexCount,
    invalidIndexCount,
    repeatedIndexTriangleCount,
    degenerateTriangleCount,
    boundsValid,
    manifoldValid: null,
    reasons,
  })
}

function buildInspection(fields) {
  return {
    triangleCount: 0,
    vertexCount: 0,
    indexed: false,
    indexCount: 0,
    nonFiniteVertexCount: 0,
    invalidIndexCount: 0,
    repeatedIndexTriangleCount: 0,
    degenerateTriangleCount: 0,
    boundsValid: false,
    manifoldValid: null,
    reasons: [],
    ...fields,
  }
}

export function logExportValidationInspection(inspection, stage = 'export') {
  if (import.meta.env?.DEV !== true) {
    return
  }
  console.info(
    '[export-validation]',
    formatExportValidationDiagnostics({
      stage,
      reasons: inspection.reasons ?? [],
      inspection,
    }),
  )
}

export function formatExportValidationDiagnostics({
  stage,
  reasons = [],
  inspection = null,
  boundaryEdgeCount = null,
  nonManifoldEdgeCount = null,
  manifoldValid = null,
} = {}) {
  return {
    stage,
    reasons,
    vertexCount: inspection?.vertexCount ?? null,
    triangleCount: inspection?.triangleCount ?? null,
    indexed: inspection?.indexed ?? null,
    indexCount: inspection?.indexCount ?? null,
    nonFiniteVertexCount: inspection?.nonFiniteVertexCount ?? null,
    invalidIndexCount: inspection?.invalidIndexCount ?? null,
    repeatedIndexTriangleCount: inspection?.repeatedIndexTriangleCount ?? null,
    degenerateTriangleCount: inspection?.degenerateTriangleCount ?? null,
    boundaryEdgeCount,
    nonManifoldEdgeCount,
    boundsValid: inspection?.boundsValid ?? null,
    manifoldValid: manifoldValid ?? inspection?.manifoldValid ?? null,
  }
}

export function logExportValidationFailed({
  stage,
  reasons,
  inspection = null,
  boundaryEdgeCount = null,
  nonManifoldEdgeCount = null,
  manifoldValid = null,
}) {
  if (import.meta.env?.DEV !== true) {
    return
  }
  const payload = formatExportValidationDiagnostics({
    stage,
    reasons,
    inspection,
    boundaryEdgeCount,
    nonManifoldEdgeCount,
    manifoldValid,
  })
  console.warn('[export-validation-failed]', payload)
}

/**
 * Remove only repeated-index triangles. Never drop small-area Manifold facets.
 */
export function cleanExportMeshTriangles(sourceGeometry) {
  const geometry = sourceGeometry.clone()
  const position = geometry.getAttribute('position')
  const index = geometry.getIndex()
  const inputTriangles = countGeometryTriangles(geometry)

  let removedRepeatedIndex = 0
  let removedDegenerate = 0
  let removedDuplicate = 0
  let removedTriangleDetails = null

  const isRepeatedIndexTriangle = (i0, i1, i2) =>
    i0 === i1 || i1 === i2 || i0 === i2

  if (index) {
    const kept = []
    for (let i = 0; i + 2 < index.count; i += 3) {
      const i0 = index.getX(i)
      const i1 = index.getX(i + 1)
      const i2 = index.getX(i + 2)
      if (isRepeatedIndexTriangle(i0, i1, i2)) {
        removedRepeatedIndex += 1
        removedDegenerate += 1
        if (!removedTriangleDetails) {
          removedTriangleDetails = captureTriangleCoords(position, i0, i1, i2, 'repeated-index')
        }
        continue
      }
      kept.push(i0, i1, i2)
    }
    geometry.setIndex(new THREE.BufferAttribute(new Uint32Array(kept), 1))
  } else {
    const keptPositions = []
    for (let i = 0; i + 2 < position.count; i += 3) {
      if (isRepeatedIndexTriangle(i, i + 1, i + 2)) {
        removedRepeatedIndex += 1
        removedDegenerate += 1
        if (!removedTriangleDetails) {
          removedTriangleDetails = captureTriangleCoords(position, i, i + 1, i + 2, 'repeated-index')
        }
        continue
      }
      keptPositions.push(
        position.getX(i),
        position.getY(i),
        position.getZ(i),
        position.getX(i + 1),
        position.getY(i + 1),
        position.getZ(i + 1),
        position.getX(i + 2),
        position.getY(i + 2),
        position.getZ(i + 2),
      )
    }
    geometry.setAttribute(
      'position',
      new THREE.BufferAttribute(new Float32Array(keptPositions), 3),
    )
    geometry.setIndex(null)
  }

  const outputTriangles = countGeometryTriangles(geometry)
  const report = {
    inputTriangles,
    removedRepeatedIndex,
    removedDegenerate,
    removedDuplicate,
    outputTriangles,
    removedTriangle: removedTriangleDetails,
  }

  if (
    import.meta.env?.DEV === true &&
    (removedRepeatedIndex > 0 || removedDegenerate > 0 || removedDuplicate > 0)
  ) {
    console.info('[export-triangle-cleanup]', report)
  }

  geometry.computeBoundingBox()
  geometry.computeBoundingSphere()
  return { geometry, ...report }
}

function captureTriangleCoords(position, i0, i1, i2, reason) {
  const read = (index) => [
    position.getX(index),
    position.getY(index),
    position.getZ(index),
  ]
  return {
    reason,
    vertices: [read(i0), read(i1), read(i2)],
  }
}

/** @deprecated Use cleanExportMeshTriangles */
export function repairExportMeshGeometry(sourceGeometry) {
  return cleanExportMeshTriangles(sourceGeometry).geometry
}

/**
 * Prepare authoritative geometry for export: inspect, remove repeated-index triangles only.
 */
export function prepareAuthoritativeGeometryForExport(authoritativeGeometry) {
  const initialInspection = inspectExportMeshGeometry(authoritativeGeometry)
  logExportValidationInspection(initialInspection, 'authoritative-initial')

  if (initialInspection.ok) {
    return {
      geometry: authoritativeGeometry,
      inspection: initialInspection,
      repaired: false,
    }
  }

  if (
    initialInspection.repeatedIndexTriangleCount === 0 &&
    initialInspection.degenerateTriangleCount === 0
  ) {
    return {
      geometry: authoritativeGeometry,
      inspection: initialInspection,
      repaired: false,
    }
  }

  const cleaned = cleanExportMeshTriangles(authoritativeGeometry)
  const inspection = inspectExportMeshGeometry(cleaned.geometry)
  logExportValidationInspection(inspection, 'authoritative-repaired')
  return {
    geometry: cleaned.geometry,
    inspection,
    repaired: true,
    cleanupReport: cleaned,
  }
}

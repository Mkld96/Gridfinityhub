import * as THREE from 'three'
import { analyzeTriangleMeshEdges } from './cutterMeshDiagnostics.js'
import { countTriangleMeshComponents } from './countTriangleMeshComponents.js'
import {
  extractPositionOnlyGeometry,
  weldMeshByPositionOnly,
} from './positionOnlyWeld.js'
import { countGeometryTriangles } from './prepareBooleanCutoutExportGeometry.js'

const VALIDATION_WELD_TOLERANCE_MM = 1e-4

/**
 * Watertight check on authoritative indexed geometry (not flat-shaded render geometry).
 */
export function validateBooleanCutoutForExport(geometry) {
  if (!geometry) {
    return {
      ok: false,
      reason: 'missing-geometry',
      message: 'No cutout geometry to export.',
    }
  }

  const position = geometry.getAttribute('position')
  if (!position || position.count < 3) {
    return {
      ok: false,
      reason: 'no-triangles',
      message: 'Cutout geometry has no triangles.',
    }
  }

  for (let i = 0; i < position.count * 3; i += 1) {
    if (!Number.isFinite(position.array[i])) {
      return {
        ok: false,
        reason: 'invalid-coordinates',
        message: 'Cutout geometry contains invalid coordinates.',
      }
    }
  }

  geometry.computeBoundingBox()
  if (!geometry.boundingBox || geometry.boundingBox.isEmpty()) {
    return {
      ok: false,
      reason: 'invalid-bounds',
      message: 'Cutout geometry bounding box is invalid.',
    }
  }

  const triangleCount = countGeometryTriangles(geometry)
  if (triangleCount <= 0) {
    return {
      ok: false,
      reason: 'no-triangles',
      message: 'Cutout geometry has zero triangles.',
    }
  }

  const topology = resolveTopologyForValidation(geometry)
  try {
    const edges = analyzeTriangleMeshEdges(topology.triVerts)
    const connectedComponentCount = countTriangleMeshComponents(topology.triVerts)

    const diagnostics = {
      indexedInput: topology.indexedInput,
      weldedForValidation: topology.weldedForValidation,
      originalVertexCount: topology.originalVertexCount,
      weldedVertexCount: topology.weldedVertexCount,
      triangleCount,
      boundaryEdgeCount: edges.boundaryEdgeCount,
      nonManifoldEdgeCount: edges.nonManifoldEdgeCount,
      connectedComponentCount,
    }

    if (connectedComponentCount !== 1) {
      return {
        ok: false,
        reason: 'multiple-components',
        message: `Cutout has ${connectedComponentCount} disconnected components (expected 1).`,
        diagnostics,
      }
    }

    if (edges.boundaryEdgeCount !== 0) {
      return {
        ok: false,
        reason: 'boundary-edges',
        message: `Cutout is not watertight (${edges.boundaryEdgeCount} boundary edges).`,
        diagnostics,
      }
    }

    if (edges.nonManifoldEdgeCount !== 0) {
      return {
        ok: false,
        reason: 'non-manifold-edges',
        message: `Cutout mesh is non-manifold (${edges.nonManifoldEdgeCount} edges).`,
        diagnostics,
      }
    }

    return { ok: true, triangleCount, diagnostics }
  } finally {
    topology.disposable?.dispose?.()
  }
}

function resolveTopologyForValidation(geometry) {
  const originalVertexCount = geometry.getAttribute('position').count
  const index = geometry.getIndex()

  if (index) {
    return {
      triVerts: index.array,
      indexedInput: true,
      weldedForValidation: false,
      originalVertexCount,
      weldedVertexCount: originalVertexCount,
      disposable: null,
    }
  }

  const sequential = extractPositionOnlyGeometry(geometry)
  const seqCount = sequential.attributes.position.count
  const seqIndex = new Uint32Array(seqCount)
  for (let i = 0; i < seqCount; i += 1) {
    seqIndex[i] = i
  }
  sequential.setIndex(new THREE.BufferAttribute(seqIndex, 1))

  const welded = weldMeshByPositionOnly(
    sequential,
    VALIDATION_WELD_TOLERANCE_MM,
  )
  sequential.dispose()

  if (!welded.index) {
    welded.dispose()
    throw new Error('Welded validation geometry has no index.')
  }

  return {
    triVerts: welded.index.array,
    indexedInput: false,
    weldedForValidation: true,
    originalVertexCount,
    weldedVertexCount: welded.attributes.position.count,
    disposable: welded,
  }
}

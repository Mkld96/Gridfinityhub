import * as THREE from 'three'
import { analyzeTriangleMeshEdges } from './cutterMeshDiagnostics.js'
import { countTriangleMeshComponents } from './countTriangleMeshComponents.js'
import {
  inspectExportMeshGeometry,
  logExportValidationFailed,
  logExportValidationInspection,
  prepareAuthoritativeGeometryForExport,
} from './exportGeometryInspection.js'
import {
  extractPositionOnlyGeometry,
  weldMeshByPositionOnly,
} from './positionOnlyWeld.js'
import { countGeometryTriangles } from './prepareBooleanCutoutExportGeometry.js'
import { VALIDATION_WELD_TOLERANCE_MM } from './exportValidationConstants.js'
import {
  logExportBoundaryEdgeIncidence,
  logExportBoundaryLoops,
  logExportTopologyStages,
  probeExportWeldTolerances,
  summarizeTopologyCounts,
} from './exportTopologyDiagnostics.js'

export { VALIDATION_WELD_TOLERANCE_MM } from './exportValidationConstants.js'

/**
 * Watertight check on authoritative indexed geometry (not flat-shaded render geometry).
 */
export function validateBooleanCutoutForExport(geometry, { repairDegenerate = true } = {}) {
  if (!geometry) {
    logExportValidationFailed({
      stage: 'validate-authoritative',
      reasons: ['missing-geometry'],
    })
    return {
      ok: false,
      reason: 'missing-geometry',
      message: 'No cutout geometry to export.',
    }
  }

  let workingGeometry = geometry
  let preparedDisposable = null

  if (repairDegenerate) {
    const prepared = prepareAuthoritativeGeometryForExport(geometry)
    workingGeometry = prepared.geometry
    preparedDisposable = prepared.repaired ? prepared.geometry : null

    if (!prepared.inspection.ok) {
      logExportValidationFailed({
        stage: 'inspect-authoritative',
        reasons: prepared.inspection.reasons,
        inspection: prepared.inspection,
      })
      preparedDisposable?.dispose?.()
      return buildInspectionFailure(prepared.inspection)
    }
  } else {
    const inspection = inspectExportMeshGeometry(geometry)
    logExportValidationInspection(inspection, 'authoritative')
    if (!inspection.ok) {
      logExportValidationFailed({
        stage: 'inspect-authoritative',
        reasons: inspection.reasons,
        inspection,
      })
      return buildInspectionFailure(inspection)
    }
  }

  const position = workingGeometry.getAttribute('position')
  if (!position || position.count < 3) {
    preparedDisposable?.dispose?.()
    return {
      ok: false,
      reason: 'no-triangles',
      message: 'Cutout geometry has no triangles.',
    }
  }

  for (let i = 0; i < position.count * 3; i += 1) {
    if (!Number.isFinite(position.array[i])) {
      preparedDisposable?.dispose?.()
      return {
        ok: false,
        reason: 'invalid-coordinates',
        message: 'Cutout geometry contains invalid coordinates.',
      }
    }
  }

  workingGeometry.computeBoundingBox()
  if (!workingGeometry.boundingBox || workingGeometry.boundingBox.isEmpty()) {
    preparedDisposable?.dispose?.()
    return {
      ok: false,
      reason: 'invalid-bounds',
      message: 'Cutout geometry bounding box is invalid.',
    }
  }

  const triangleCount = countGeometryTriangles(workingGeometry)
  if (triangleCount <= 0) {
    preparedDisposable?.dispose?.()
    return {
      ok: false,
      reason: 'no-triangles',
      message: 'Cutout geometry has zero triangles.',
    }
  }

  const topology = resolveTopologyForValidation(workingGeometry)
  try {
    const edges = analyzeTriangleMeshEdges(topology.triVerts)
    const connectedComponentCount = countTriangleMeshComponents(topology.triVerts)

    const meshInspection = inspectExportMeshGeometry(workingGeometry)
    const diagnostics = {
      indexedInput: topology.indexedInput,
      weldedForValidation: topology.weldedForValidation,
      originalVertexCount: topology.originalVertexCount,
      weldedVertexCount: topology.weldedVertexCount,
      triangleCount,
      boundaryEdgeCount: edges.boundaryEdgeCount,
      nonManifoldEdgeCount: edges.nonManifoldEdgeCount,
      connectedComponentCount,
      nonFiniteVertexCount: meshInspection.nonFiniteVertexCount,
      invalidIndexCount: meshInspection.invalidIndexCount,
      repeatedIndexTriangleCount: meshInspection.repeatedIndexTriangleCount,
      degenerateTriangleCount: meshInspection.degenerateTriangleCount,
      boundsValid: meshInspection.boundsValid,
      manifoldValid: edges.boundaryEdgeCount === 0 && edges.nonManifoldEdgeCount === 0,
    }

    logExportValidationInspection(
      { ...meshInspection, manifoldValid: diagnostics.manifoldValid },
      'topology-check',
    )

    if (connectedComponentCount !== 1) {
      logExportTopologyFailureDiagnostics(workingGeometry, {
        stage: 'topology',
        reasons: ['multiple-components'],
        manifoldValid: diagnostics.manifoldValid,
      })
      logExportValidationFailed({
        stage: 'topology',
        reasons: ['multiple-components'],
        inspection: meshInspection,
        boundaryEdgeCount: edges.boundaryEdgeCount,
        nonManifoldEdgeCount: edges.nonManifoldEdgeCount,
        manifoldValid: diagnostics.manifoldValid,
      })
      return {
        ok: false,
        reason: 'multiple-components',
        message: `Cutout has ${connectedComponentCount} disconnected components (expected 1).`,
        diagnostics,
        exportGeometry: preparedDisposable,
      }
    }

    if (edges.boundaryEdgeCount !== 0) {
      logExportTopologyFailureDiagnostics(workingGeometry, {
        stage: 'topology',
        reasons: ['boundary-edges'],
        manifoldValid: diagnostics.manifoldValid,
      })
      logExportValidationFailed({
        stage: 'topology',
        reasons: ['boundary-edges'],
        inspection: meshInspection,
        boundaryEdgeCount: edges.boundaryEdgeCount,
        nonManifoldEdgeCount: edges.nonManifoldEdgeCount,
        manifoldValid: diagnostics.manifoldValid,
      })
      return {
        ok: false,
        reason: 'boundary-edges',
        message: `Cutout is not watertight (${edges.boundaryEdgeCount} boundary edges).`,
        diagnostics,
        exportGeometry: preparedDisposable,
      }
    }

    if (edges.nonManifoldEdgeCount !== 0) {
      logExportTopologyFailureDiagnostics(workingGeometry, {
        stage: 'topology',
        reasons: ['non-manifold-edges'],
        manifoldValid: diagnostics.manifoldValid,
      })
      logExportValidationFailed({
        stage: 'topology',
        reasons: ['non-manifold-edges'],
        inspection: meshInspection,
        boundaryEdgeCount: edges.boundaryEdgeCount,
        nonManifoldEdgeCount: edges.nonManifoldEdgeCount,
        manifoldValid: diagnostics.manifoldValid,
      })
      return {
        ok: false,
        reason: 'non-manifold-edges',
        message: `Cutout mesh is non-manifold (${edges.nonManifoldEdgeCount} edges).`,
        diagnostics,
        exportGeometry: preparedDisposable,
      }
    }

    return {
      ok: true,
      triangleCount,
      diagnostics,
      exportGeometry: preparedDisposable ?? workingGeometry,
    }
  } finally {
    topology.disposable?.dispose?.()
  }
}

function logExportTopologyFailureDiagnostics(geometry, { stage, reasons, manifoldValid }) {
  if (import.meta.env?.DEV !== true) {
    return
  }

  logExportBoundaryLoops(geometry, { stage })
  logExportBoundaryEdgeIncidence(geometry)
  probeExportWeldTolerances(geometry)
  logExportTopologyStages(
    {
      authoritative: summarizeTopologyCounts(geometry),
      stage,
      reasons,
      manifoldValid,
    },
    { label: 'export-topology-failure' },
  )
}

function buildInspectionFailure(inspection) {
  const reason = inspection.reasons[0] ?? 'inspection-failed'
  let message = 'The cutout mesh failed export validation.'
  if (reason === 'non-finite-coordinates') {
    message = 'Export failed: generated mesh contains invalid coordinates.'
  } else if (reason === 'no-triangles') {
    message = 'Export failed: generated mesh has no printable surfaces.'
  } else if (reason === 'invalid-bounds') {
    message = 'Export failed: generated mesh bounds are invalid.'
  } else if (inspection.repeatedIndexTriangleCount > 0) {
    message = `Export failed: generated mesh contains ${inspection.repeatedIndexTriangleCount} repeated-index triangles.`
  } else if (inspection.degenerateTriangleCount > 0) {
    message = `Export failed: generated mesh contains ${inspection.degenerateTriangleCount} degenerate triangles.`
  } else if (inspection.invalidIndexCount > 0) {
    message = `Export failed: generated mesh contains ${inspection.invalidIndexCount} invalid triangle indices.`
  }
  return {
    ok: false,
    reason,
    message,
    diagnostics: inspection,
  }
}

export function inspectWeldedExportTopology(geometry, tolerance = VALIDATION_WELD_TOLERANCE_MM) {
  const topology = resolveTopologyForValidation(geometry, tolerance)
  try {
    const edges = analyzeTriangleMeshEdges(topology.triVerts)
    return {
      boundaryEdgeCount: edges.boundaryEdgeCount,
      nonManifoldEdgeCount: edges.nonManifoldEdgeCount,
      weldedForValidation: topology.weldedForValidation,
      indexedInput: topology.indexedInput,
      weldedVertexCount: topology.weldedVertexCount,
      originalVertexCount: topology.originalVertexCount,
    }
  } finally {
    topology.disposable?.dispose?.()
  }
}

function resolveTopologyForValidation(geometry, tolerance = VALIDATION_WELD_TOLERANCE_MM) {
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
    tolerance,
  )
  sequential.dispose()

  if (!welded?.triVerts?.length) {
    throw new Error('Welded validation geometry has no triangles.')
  }

  return {
    triVerts: welded.triVerts,
    indexedInput: false,
    weldedForValidation: true,
    originalVertexCount,
    weldedVertexCount: welded.weldedVertexCount,
    disposable: null,
  }
}

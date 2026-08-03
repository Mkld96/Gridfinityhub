import * as THREE from 'three'
import { analyzeTriangleMeshEdges, collectBoundaryEdgeIncidence } from './cutterMeshDiagnostics.js'
import { detectBoundaryLoops, readVertex } from './boundaryLoopAnalysis.js'
import {
  authoritativeGeometryFromManifoldMesh,
} from './manifoldToThreeGeometry.js'
import {
  cleanExportMeshTriangles,
  inspectExportMeshGeometry,
  prepareAuthoritativeGeometryForExport,
} from './exportGeometryInspection.js'
import { weldMeshByPositionOnly } from './positionOnlyWeld.js'
import { VALIDATION_WELD_TOLERANCE_MM } from './exportValidationConstants.js'
import { countGeometryTriangles } from './prepareBooleanCutoutExportGeometry.js'
import { prepareBooleanCutoutExportGeometry } from './prepareBooleanCutoutExportGeometry.js'

const WELD_TOLERANCE_PROBE_MM = [1e-7, 1e-6, 1e-5]

/**
 * Summarize indexed triangle topology counts for a pipeline stage.
 */
export function summarizeTopologyCounts(geometry, { degenerateTriangleCount = null } = {}) {
  if (!geometry) {
    return null
  }

  const index = geometry.getIndex()
  const triVerts = index?.array ?? null
  const edges = triVerts ? analyzeTriangleMeshEdges(triVerts) : {
    boundaryEdgeCount: null,
    nonManifoldEdgeCount: null,
  }
  const inspection = inspectExportMeshGeometry(geometry)

  return {
    vertexCount: geometry.getAttribute('position')?.count ?? 0,
    triangleCount: countGeometryTriangles(geometry),
    boundaryEdgeCount: edges.boundaryEdgeCount,
    nonManifoldEdgeCount: edges.nonManifoldEdgeCount,
    degenerateTriangleCount:
      degenerateTriangleCount ?? inspection.degenerateTriangleCount,
  }
}

/**
 * Inspect export topology at Manifold → conversion → cleanup → pre-STL → STL reimport stages.
 */
export function inspectExportTopologyAtStages(manifoldMesh) {
  const disposables = []
  const stages = {}

  stages.rawManifold = summarizeManifoldMeshTopology(manifoldMesh)

  const converted = authoritativeGeometryFromManifoldMesh(manifoldMesh)
  disposables.push(converted)
  stages.convertedIndexed = summarizeTopologyCounts(converted)

  const cleaned = cleanExportMeshTriangles(converted)
  if (cleaned.geometry !== converted) {
    disposables.push(cleaned.geometry)
  }
  stages.afterCleanup = summarizeTopologyCounts(cleaned.geometry, {
    degenerateTriangleCount: cleaned.removedDegenerate,
  })

  const prepared = prepareAuthoritativeGeometryForExport(cleaned.geometry)
  if (prepared.repaired && prepared.geometry !== cleaned.geometry) {
    disposables.push(prepared.geometry)
  }
  stages.afterPrepare = summarizeTopologyCounts(prepared.geometry)

  const exportAligned = prepareBooleanCutoutExportGeometry(prepared.geometry)
  disposables.push(exportAligned)
  stages.beforeStlExport = summarizeTopologyCounts(exportAligned)

  return { stages, disposables, cleanupReport: cleaned }
}

function summarizeManifoldMeshTopology(mesh) {
  const edges = analyzeTriangleMeshEdges(mesh.triVerts)
  return {
    vertexCount: mesh.vertProperties.length / (mesh.numProp ?? 3),
    triangleCount: mesh.triVerts.length / 3,
    boundaryEdgeCount: edges.boundaryEdgeCount,
    nonManifoldEdgeCount: edges.nonManifoldEdgeCount,
    degenerateTriangleCount: 0,
    numProp: mesh.numProp ?? 3,
  }
}

/**
 * Log concise boundary-loop summaries for export failure diagnosis.
 */
export function logExportBoundaryLoops(geometry, { stage = 'topology' } = {}) {
  if (import.meta.env?.DEV !== true) {
    return []
  }

  const position = geometry.getAttribute('position')
  const index = geometry.getIndex()
  if (!position || !index) {
    return []
  }

  const vertProperties = position.array
  const { loops } = detectBoundaryLoops(vertProperties, index.array)
  const bounds = geometry.boundingBox ?? new THREE.Box3().setFromBufferAttribute(position)
  const summaries = []

  loops.forEach((loop, loopIndex) => {
    const vertices = loop.vertices.map((vertexIndex) => {
      const v = new THREE.Vector3()
      readVertex(vertProperties, vertexIndex, v)
      return [v.x, v.y, v.z]
    })

    const centroid = new THREE.Vector3()
    for (const coords of vertices) {
      centroid.x += coords[0]
      centroid.y += coords[1]
      centroid.z += coords[2]
    }
    if (vertices.length > 0) {
      centroid.multiplyScalar(1 / vertices.length)
    }

    const payload = {
      loopIndex,
      edgeCount: loop.edgeKeys.length,
      vertexCount: loop.vertexCount,
      perimeter: loop.perimeter,
      bounds: {
        min: [bounds.min.x, bounds.min.y, bounds.min.z],
        max: [bounds.max.x, bounds.max.y, bounds.max.z],
      },
      centroid: [centroid.x, centroid.y, centroid.z],
      vertices,
    }
    console.warn('[export-boundary-loop]', payload)
    summaries.push(payload)
  })

  return summaries
}

/**
 * Log boundary-edge incidence for each open edge.
 */
export function logExportBoundaryEdgeIncidence(geometry) {
  if (import.meta.env?.DEV !== true) {
    return []
  }

  const position = geometry.getAttribute('position')
  const index = geometry.getIndex()
  if (!position || !index) {
    return []
  }

  const entries = collectBoundaryEdgeIncidence(index.array)
  const vertProperties = position.array
  const reports = entries.map((entry) => {
    const a = new THREE.Vector3()
    const b = new THREE.Vector3()
    readVertex(vertProperties, entry.vertexA, a)
    readVertex(vertProperties, entry.vertexB, b)
    const report = {
      vertexA: [a.x, a.y, a.z],
      vertexB: [b.x, b.y, b.z],
      incidentFaceCount: entry.incidentFaceCount,
      adjacentFaceIndices: entry.adjacentFaceIndices,
    }
    console.warn('[export-boundary-edge]', report)
    return report
  })

  return reports
}

/**
 * Probe whether boundary edges disappear under tighter export weld tolerances.
 */
export function probeExportWeldTolerances(geometry, tolerances = WELD_TOLERANCE_PROBE_MM) {
  const index = geometry.getIndex()
  if (!index) {
    return []
  }

  const results = tolerances.map((tolerance) => {
    const welded = weldMeshByPositionOnly(geometry, tolerance)
    const edges = analyzeTriangleMeshEdges(welded.triVerts)
    return {
      tolerance,
      boundaryEdgeCount: edges.boundaryEdgeCount,
      nonManifoldEdgeCount: edges.nonManifoldEdgeCount,
      weldedVertexCount: welded.weldedVertexCount,
    }
  })

  if (import.meta.env?.DEV === true) {
    console.info('[export-weld-tolerance-probe]', results)
  }

  return results
}

export function logExportTopologyStages(stages, { label = 'export-topology-stages' } = {}) {
  if (import.meta.env?.DEV !== true) {
    return
  }
  console.info(`[${label}]`, stages)
}

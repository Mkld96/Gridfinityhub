import { measureManifoldSolidIntersection } from '../manifoldBox.js'
import { getManifoldMeshBounds } from '../manifoldMeshBounds.js'
import {
  computeMeshSignedVolumeMm3,
  summarizeManifoldMesh,
} from '../meshMeshSummary.js'
import { deleteManifold } from './prototypeManifoldLifetime.js'

export function countManifoldComponentsSafe(manifold) {
  if (!manifold) {
    return 0
  }

  if (typeof manifold.decompose !== 'function') {
    return 1
  }

  const parts = manifold.decompose()
  const count = parts.length
  for (const part of parts) {
    deleteManifold('decompose-part', part)
  }
  return count
}

function computeMeshCentroid(mesh, numProp = 3) {
  const { vertProperties, triVerts } = mesh
  if (!vertProperties?.length || !triVerts?.length) {
    return null
  }

  let sumX = 0
  let sumY = 0
  let sumZ = 0
  let count = 0

  for (let t = 0; t < triVerts.length; t += 3) {
    for (let corner = 0; corner < 3; corner += 1) {
      const index = triVerts[t + corner] * numProp
      sumX += vertProperties[index]
      sumY += vertProperties[index + 1]
      sumZ += vertProperties[index + 2]
      count += 1
    }
  }

  if (count === 0) {
    return null
  }

  return {
    x: sumX / count,
    y: sumY / count,
    z: sumZ / count,
  }
}

/**
 * Decompose and inspect each connected component (decomposed parts are deleted).
 */
export function inspectManifoldComponents(manifold, label = 'manifold') {
  if (!manifold || typeof manifold.decompose !== 'function') {
    return []
  }

  const parts = manifold.decompose()
  const reports = parts.map((part, index) => {
    const mesh = part.getMesh()
    const summary = summarizeManifoldMesh(mesh)
    const bounds = getManifoldMeshBounds(mesh)
    const volumeMm3 = Math.abs(computeMeshSignedVolumeMm3(mesh))
    const centroid = computeMeshCentroid(mesh)

    const report = {
      label,
      index,
      bounds,
      volumeMm3,
      triangleCount: summary.triangleCount,
      boundaryEdgeCount: summary.boundaryEdgeCount,
      nonManifoldEdgeCount: summary.nonManifoldEdgeCount,
      centroid,
      minY: bounds.minY,
      maxY: bounds.maxY,
    }

    deleteManifold(`decompose-${label}-${index}`, part)
    return report
  })

  return reports
}

export function snapshotConstructionStage(manifold, stage, builderPartId = null) {
  if (!manifold) {
    return {
      stage,
      builderPartId,
      available: false,
      connectedComponentCount: null,
      boundaryEdgeCount: null,
      nonManifoldEdgeCount: null,
      triangleCount: null,
      volumeMm3: null,
      bounds: null,
    }
  }

  const mesh = manifold.getMesh()
  const summary = summarizeManifoldMesh(mesh)
  const bounds = getManifoldMeshBounds(mesh)

  return {
    stage,
    builderPartId,
    available: true,
    connectedComponentCount: countManifoldComponentsSafe(manifold),
    boundaryEdgeCount: summary.boundaryEdgeCount,
    nonManifoldEdgeCount: summary.nonManifoldEdgeCount,
    triangleCount: summary.triangleCount,
    volumeMm3: Math.abs(computeMeshSignedVolumeMm3(mesh)),
    bounds,
  }
}

export function describeTopologyFailure(stage) {
  if (!stage?.available) {
    return `${stage?.stage ?? 'unknown'}: unavailable`
  }

  if (stage.boundaryEdgeCount > 0) {
    return `${stage.stage}: Lip contains open boundaries (boundary=${stage.boundaryEdgeCount}).`
  }

  if (stage.nonManifoldEdgeCount > 0) {
    return `${stage.stage}: Lip contains non-manifold edges (nonManifold=${stage.nonManifoldEdgeCount}).`
  }

  if (stage.connectedComponentCount > 1) {
    return `${stage.stage}: Lip contains ${stage.connectedComponentCount} disconnected closed components before placement.`
  }

  if (stage.connectedComponentCount !== 1) {
    return `${stage.stage}: Lip is missing or empty.`
  }

  return null
}

export function stagePassesClosedSolid(stage) {
  return (
    stage.available &&
    stage.connectedComponentCount === 1 &&
    stage.boundaryEdgeCount === 0 &&
    stage.nonManifoldEdgeCount === 0
  )
}

export function logConstructionStages(stages) {
  console.info('[Gridfinity lip construction stages]', stages)
}

export function logComponentInspection(label, components) {
  console.info(`[Gridfinity lip components] ${label}`, components)
}

export function logPairIntersection(wasm, manifoldA, manifoldB, label) {
  if (!manifoldA || !manifoldB) {
    return null
  }

  const report = measureManifoldSolidIntersection(wasm, manifoldA, manifoldB, label)
  console.info(`[Gridfinity lip intersection] ${label}`, report)
  return report
}

export function findFirstMultiComponentStage(stages) {
  for (const stage of stages) {
    if (stage.available && stage.connectedComponentCount > 1) {
      return stage.stage
    }
  }
  return null
}

export function inferComponentBuilderPart(report) {
  const spanY = report.maxY - report.minY
  const centerY = report.centroid?.y ?? (report.minY + report.maxY) / 2

  if (spanY <= 1.05 && centerY >= 2.5) {
    return 'upper-top-rim-band'
  }

  if (spanY >= 1.8 && centerY <= 1.3) {
    return 'lower-vertical-band'
  }

  if (spanY <= 0.6) {
    return 'hidden-connection-ring-candidate'
  }

  return 'unknown-band'
}

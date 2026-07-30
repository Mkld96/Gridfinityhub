import { measureManifoldSolidIntersection } from '../manifoldBox.js'
import { getManifoldMeshBounds } from '../manifoldMeshBounds.js'
import {
  computeMeshSignedVolumeMm3,
  summarizeManifoldMesh,
} from '../meshMeshSummary.js'
import { copyManifoldMeshToPlain, deleteManifold } from './prototypeManifoldLifetime.js'

const BOUNDS_EPS_MM = 0.15
const VOLUME_DUPLICATE_RATIO = 0.92

export const ISOLATED_LIP_ASSEMBLY_EXPRESSION =
  'isolatedLipBeforeTransform = subtractManifold(outerShell, innerCutter)'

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

  return { x: sumX / count, y: sumY / count, z: sumZ / count }
}

function boundsSpan(bounds) {
  if (!bounds) {
    return { spanX: null, spanY: null, spanZ: null }
  }

  return {
    spanX: bounds.maxX - bounds.minX,
    spanY: bounds.maxY - bounds.minY,
    spanZ: bounds.maxZ - bounds.minZ,
  }
}

function boundsNearlyEqual(a, b, epsilon = BOUNDS_EPS_MM) {
  if (!a || !b) {
    return false
  }

  return (
    Math.abs(a.minX - b.minX) <= epsilon &&
    Math.abs(a.maxX - b.maxX) <= epsilon &&
    Math.abs(a.minY - b.minY) <= epsilon &&
    Math.abs(a.maxY - b.maxY) <= epsilon &&
    Math.abs(a.minZ - b.minZ) <= epsilon &&
    Math.abs(a.maxZ - b.maxZ) <= epsilon
  )
}

function verticalGapMm(a, b) {
  if (a.maxY < b.minY) {
    return b.minY - a.maxY
  }

  if (b.maxY < a.minY) {
    return a.minY - b.maxY
  }

  return 0
}

function verticalOverlapMm(a, b) {
  const overlap = Math.min(a.maxY, b.maxY) - Math.max(a.minY, b.minY)
  return Math.max(0, overlap)
}

function buildComponentReport(part, index, label) {
  const mesh = part.getMesh()
  const summary = summarizeManifoldMesh(mesh)
  const bounds = getManifoldMeshBounds(mesh)
  const { spanX, spanY, spanZ } = boundsSpan(bounds)
  const centroid = computeMeshCentroid(mesh)

  return {
    label,
    index,
    triangleCount: summary.triangleCount,
    volumeMm3: Math.abs(computeMeshSignedVolumeMm3(mesh)),
    bounds,
    centroid,
    minY: bounds.minY,
    maxY: bounds.maxY,
    outerSpanX: spanX,
    outerSpanZ: spanZ,
    verticalSpan: spanY,
    innerOpeningSpanX: null,
    innerOpeningSpanZ: null,
    innerOpeningNote:
      'Inner opening not measurable from axis-aligned bounds of a ring solid.',
    boundaryEdgeCount: summary.boundaryEdgeCount,
    nonManifoldEdgeCount: summary.nonManifoldEdgeCount,
  }
}

export function auditIsolatedLipAssembly(constructionStages = []) {
  const stageById = Object.fromEntries(
    constructionStages.filter((stage) => stage.available).map((stage) => [stage.stage, stage]),
  )

  const operands = [
    {
      name: 'outerShell',
      purpose: 'Positive outer profile solid (constant-width vertical shell)',
      includedInFinalUnion: false,
      consumedBy: 'subtractManifold minuend',
      stage: stageById.A_outerLipSolid ?? null,
      shouldBeInFinalResult: false,
    },
    {
      name: 'innerCutter',
      purpose: 'Positive inner void cutter (lower wall + upper slope loft)',
      includedInFinalUnion: false,
      consumedBy: 'subtractManifold subtrahend',
      stage: stageById.B_innerCutter ?? null,
      shouldBeInFinalResult: false,
    },
    {
      name: 'visibleLip',
      purpose: 'Final visible lip ring = outerShell − innerCutter',
      includedInFinalUnion: false,
      consumedBy: 'becomes isolatedLipBeforeTransform when applyPlacement=false',
      stage: stageById.C_visibleLipAfterSubtract ?? null,
      shouldBeInFinalResult: true,
    },
  ]

  return {
    expression: ISOLATED_LIP_ASSEMBLY_EXPRESSION,
    finalUnionOperands: ['visibleLip only — no union list'],
    operands,
    duplicateCandidates: [
      'visibleLip and completedLip are the same reference — not duplicated',
      'outerShell must not appear in any union after subtraction',
      'innerCutter must not appear in any union after subtraction',
      'hidden connection ring is only added in full-bin integration, not isolated lip',
    ],
  }
}

export function classifyComponentRelationship(reports, pairIntersection = null) {
  if (!reports?.length) {
    return { code: 'UNKNOWN', label: 'Unknown', reason: 'No component reports.' }
  }

  if (reports.length !== 2) {
    return {
      code: 'UNKNOWN',
      label: 'Unknown',
      reason: `Expected 2 components, found ${reports.length}.`,
    }
  }

  const [a, b] = reports
  const volRatio =
    Math.min(a.volumeMm3, b.volumeMm3) / Math.max(a.volumeMm3, b.volumeMm3)
  const duplicateBounds = boundsNearlyEqual(a.bounds, b.bounds)
  const yGap = verticalGapMm(a.bounds, b.bounds)
  const yOverlap = verticalOverlapMm(a.bounds, b.bounds)
  const xzSimilar =
    Math.abs(a.outerSpanX - b.outerSpanX) < 1.5 &&
    Math.abs(a.outerSpanZ - b.outerSpanZ) < 1.5
  const minVol = Math.min(a.volumeMm3, b.volumeMm3)
  const nestedComponents =
    pairIntersection &&
    pairIntersection.volumeMm3 > 0 &&
    minVol > 0 &&
    pairIntersection.volumeMm3 >= minVol * 0.95

  if (duplicateBounds && volRatio >= VOLUME_DUPLICATE_RATIO) {
    return {
      code: 'A',
      label: 'duplicate lip rings',
      reason: 'Both components have nearly identical bounds and volumes.',
      volRatio,
      yGap,
      yOverlap,
      pairIntersection,
    }
  }

  if (nestedComponents) {
    return {
      code: 'E',
      label: 'accidental cutter or intermediate solid included in the result',
      reason:
        'One decomposed component is fully nested inside the other (intersection volume ≈ smaller component). Per-component signed volumes over-count; use combined mesh volume for material total. Likely caused by a multi-component inner cutter with zero junction overlap.',
      volRatio,
      yGap,
      yOverlap,
      pairIntersection,
    }
  }

  if (yOverlap > 0.02 && xzSimilar) {
    return {
      code: 'C',
      label: 'outer ring plus accidental inner ring',
      reason: 'Components are concentric with different X/Z spans and overlapping vertical ranges.',
      volRatio,
      yGap,
      yOverlap,
      pairIntersection,
    }
  }

  if (yOverlap <= 0.02 && yGap <= 0.35) {
    return {
      code: 'D',
      label: 'separate upper and lower profile sections',
      reason: 'Components meet or nearly meet at one height but do not overlap vertically.',
      volRatio,
      yGap,
      yOverlap,
      pairIntersection,
    }
  }

  if (yOverlap <= 0.02 && Math.abs(a.centroid.y - b.centroid.y) > 0.5) {
    return {
      code: 'B',
      label: 'visible lip plus hidden connection ring',
      reason: 'One component sits above/below the other with separated vertical bounds.',
      volRatio,
      yGap,
      yOverlap,
      pairIntersection,
    }
  }

  if (pairIntersection && pairIntersection.volumeMm3 <= 0) {
    return {
      code: 'E',
      label: 'accidental cutter or intermediate solid',
      reason:
        'Bounds may overlap but volumetric intersection is empty — likely non-overlapping ring regions or helper solid.',
      volRatio,
      yGap,
      yOverlap,
      pairIntersection,
    }
  }

  return {
    code: 'D',
    label: 'separate upper and lower profile sections',
    reason: 'Default classification from vertical separation and distinct band bounds.',
    volRatio,
    yGap,
    yOverlap,
    pairIntersection,
  }
}

export function formatComponentReportText(report) {
  const bounds = report.bounds
  return [
    `Component ${report.index}:`,
    `  triangles: ${report.triangleCount}`,
    `  volume: ${report.volumeMm3.toFixed(3)} mm³`,
    `  bounds: X[${bounds.minX.toFixed(3)}, ${bounds.maxX.toFixed(3)}] Y[${bounds.minY.toFixed(3)}, ${bounds.maxY.toFixed(3)}] Z[${bounds.minZ.toFixed(3)}, ${bounds.maxZ.toFixed(3)}]`,
    `  centroid: (${report.centroid?.x.toFixed(3) ?? '—'}, ${report.centroid?.y.toFixed(3) ?? '—'}, ${report.centroid?.z.toFixed(3) ?? '—'})`,
    `  vertical: minY=${report.minY.toFixed(3)} maxY=${report.maxY.toFixed(3)} span=${report.verticalSpan.toFixed(3)}`,
    `  outer X/Z: ${report.outerSpanX.toFixed(3)} × ${report.outerSpanZ.toFixed(3)} mm`,
    `  inner opening: ${report.innerOpeningNote}`,
  ].join('\n')
}

/**
 * Decompose a Manifold into component reports and plain mesh copies.
 * Decomposed Manifold parts are deleted; the source manifold is unchanged.
 */
export function decomposeLipComponents(manifold, wasm = null, label = 'isolatedLipBeforeTransform') {
  if (!manifold || typeof manifold.decompose !== 'function') {
    return null
  }

  const parts = manifold.decompose()
  const components = parts.map((part, index) => {
    const report = buildComponentReport(part, index, label)
    const plainMesh = copyManifoldMeshToPlain(part.getMesh())
    return { report, plainMesh }
  })

  let pairIntersection = null
  if (parts.length === 2 && wasm) {
    pairIntersection = measureManifoldSolidIntersection(
      wasm,
      parts[0],
      parts[1],
      'component0∩component1',
    )
  }

  for (const part of parts) {
    deleteManifold('lip-diagnostic-component', part)
  }

  const reports = components.map((entry) => entry.report)
  const classification = classifyComponentRelationship(reports, pairIntersection)

  const formattedText = reports.map((report) => formatComponentReportText(report)).join('\n\n')

  console.info(`[Gridfinity lip decompose] ${label}\n${formattedText}`)
  console.info('[Gridfinity lip component classification]', classification)
  if (pairIntersection) {
    console.info('[Gridfinity lip component intersection]', pairIntersection)
  }

  return {
    label,
    components,
    reports,
    pairIntersection,
    classification,
    formattedText,
    componentCount: reports.length,
  }
}

export function runIsolatedLipComponentDiagnostics(wasm, manifold, constructionStages = []) {
  const decomposition = decomposeLipComponents(manifold, wasm, 'isolatedLipBeforeTransform')
  const assemblyAudit = auditIsolatedLipAssembly(constructionStages)

  console.info('[Gridfinity lip assembly audit]', assemblyAudit)

  return {
    ...decomposition,
    assemblyAudit,
  }
}

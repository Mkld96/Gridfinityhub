import * as THREE from 'three'
import {
  buildEditorBinRenderPolicyReport,
  classifyBinMeshSource,
  classifyEditorBinPolicyState,
  EDITOR_BIN_BLANK_STUCK_MS,
} from './editorBinRenderPolicy.js'

/** Shared stencil reference for volume cutout testing on the blank. */
export const INSTANT_CUTOUT_STENCIL_REF = 0

/**
 * Shared render-order values for the instant-cutout pass.
 * Lower values draw first. Sequence: mask back/front → blank → guides → gizmo.
 */
export const INSTANT_CUTOUT_RENDER_ORDER = {
  MASK_BACK: 10,
  MASK_FRONT: 11,
  BLANK: 20,
  EXACT: 5,
  GUIDE: 30,
  GUIDE_WIREFRAME: 31,
  GIZMO: 1000,
  /** @deprecated Use MASK_BACK */
  MASK: 10,
}

const BIN_MESH_NAMES = new Set([
  'gridfinity-blank',
  'boolean-cutout-result',
  'editor-visible-bin',
])

const BIN_MATERIAL_BASE = {
  color: '#d7e6f5',
  metalness: 0,
  roughness: 0.7,
  flatShading: true,
  side: THREE.FrontSide,
  depthWrite: true,
  depthTest: true,
}

export function isStencilBufferSupported(gl) {
  return Boolean(gl?.getContextAttributes?.()?.stencil ?? gl?.stencil)
}

export function logStencilBufferAvailability(gl) {
  if (!import.meta.env.DEV) {
    return
  }
  const stencilAvailable = Boolean(gl?.getContextAttributes?.()?.stencil)
  console.info('[instant-cutout] stencil-buffer', { stencilAvailable })
}

export function isInstantCutoutMaskDebugVisible() {
  return (
    import.meta.env?.DEV &&
    import.meta.env?.VITE_INSTANT_CUTOUT_MASK_DEBUG === '1'
  )
}

export function isInstantCutoutBlankStencilTestActive() {
  return (
    import.meta.env?.DEV &&
    import.meta.env?.VITE_INSTANT_CUTOUT_BLANK_STENCIL_TEST === '1'
  )
}

export function isInstantCutoutMaskDepthTestDisabled() {
  return (
    import.meta.env?.DEV &&
    import.meta.env?.VITE_INSTANT_CUTOUT_MASK_DEPTH_TEST_OFF === '1'
  )
}

const loggedStencilClearKeys = new Set()

/**
 * Single authoritative stencil clear before mask/blank render-order passes.
 * `renderer` is a THREE.WebGLRenderer — never call raw WebGL methods on it.
 */
export function clearInstantCutoutStencilBuffer(renderer, stencilValue = 0) {
  if (!renderer) {
    return false
  }

  const context = renderer.getContext?.()
  if (!context) {
    return false
  }

  if (import.meta.env?.DEV) {
    const contextAttributes = context.getContextAttributes?.()
    const logKey = `${Boolean(renderer)}:${Boolean(context)}:${contextAttributes?.stencil === true}`
    if (!loggedStencilClearKeys.has(logKey)) {
      loggedStencilClearKeys.add(logKey)
      console.info('[instant-cutout-stencil-clear]', {
        rendererAvailable: Boolean(renderer),
        contextAvailable: Boolean(context),
        stencilAvailable: contextAttributes?.stencil === true,
        clearMethod: 'context.clearStencil + renderer.clear',
      })
    }
  }

  // Ensure the stencil write mask allows clearing all bits.
  context.stencilMask(0xff)
  context.clearStencil(stencilValue)
  // Clear stencil only — do not clear color or depth.
  renderer.clear(false, false, true)

  return true
}

export function resetInstantCutoutStencilClearDiagnosticsForTests() {
  loggedStencilClearKeys.clear()
}

function isBlankStencilMaterial(material) {
  return (
    material?.stencilWrite === true &&
    material?.stencilFunc === THREE.EqualStencilFunc &&
    material?.stencilRef === INSTANT_CUTOUT_STENCIL_REF
  )
}

function applyMaskMaterialDefaults(material) {
  material.transparent = false
  material.opacity = 1
  material.visible = true
  material.colorWrite = false
  material.depthWrite = false
  material.depthTest = !isInstantCutoutMaskDepthTestDisabled()
  if (isInstantCutoutMaskDebugVisible()) {
    material.colorWrite = true
    material.color.set(0xff00ff)
  }
  material.needsUpdate = true
  return material
}

function materialHasInstantCutoutStencilState(material) {
  if (!material) {
    return false
  }
  return (
    material.stencilWrite === true ||
    material.stencilFunc === THREE.NotEqualStencilFunc ||
    material.stencilFunc === THREE.EqualStencilFunc
  )
}

function isObjectSceneVisible(object) {
  if (!object?.isObject3D || !object.visible) {
    return false
  }

  let parent = object.parent
  while (parent) {
    if (!parent.visible) {
      return false
    }
    parent = parent.parent
  }

  const material = object.material
  const materials = Array.isArray(material) ? material : [material]
  for (const entry of materials) {
    if (entry && entry.visible === false) {
      return false
    }
  }

  return true
}

function describeVisibleBinMesh(object) {
  const material = object.material
  const primaryMaterial = Array.isArray(material) ? material[0] : material

  return {
    uuid: object.uuid,
    name: object.name ?? null,
    parentName: object.parent?.name ?? null,
    visible: object.visible,
    materialName: primaryMaterial?.name ?? primaryMaterial?.type ?? null,
    geometryUuid: object.geometry?.uuid ?? null,
    renderOrder: object.renderOrder ?? 0,
    source: classifyBinMeshSource(object),
    hasStencilState: materialHasInstantCutoutStencilState(primaryMaterial),
  }
}

function collectVisibleBinMeshes(scene) {
  /** @type {Array<ReturnType<typeof describeVisibleBinMesh>>} */
  const visibleBins = []

  scene?.traverse?.((object) => {
    if (object.type !== 'Mesh' || !BIN_MESH_NAMES.has(object.name)) {
      return
    }
    if (!isObjectSceneVisible(object)) {
      return
    }
    visibleBins.push(describeVisibleBinMesh(object))
  })

  return visibleBins
}

/**
 * Back-face volume stencil pass — increment wrapped stencil on depth fail.
 */
export function createInstantCutoutMaskBackMaterial() {
  const material = applyMaskMaterialDefaults(
    new THREE.MeshBasicMaterial({
      side: THREE.BackSide,
      stencilWrite: true,
      stencilRef: INSTANT_CUTOUT_STENCIL_REF,
      stencilFunc: THREE.AlwaysStencilFunc,
      stencilFail: THREE.KeepStencilOp,
      stencilZFail: THREE.IncrementWrapStencilOp,
      stencilZPass: THREE.KeepStencilOp,
    }),
  )
  return material
}

/**
 * Front-face volume stencil pass — decrement wrapped stencil on depth fail.
 */
export function createInstantCutoutMaskFrontMaterial() {
  const material = applyMaskMaterialDefaults(
    new THREE.MeshBasicMaterial({
      side: THREE.FrontSide,
      stencilWrite: true,
      stencilRef: INSTANT_CUTOUT_STENCIL_REF,
      stencilFunc: THREE.AlwaysStencilFunc,
      stencilFail: THREE.KeepStencilOp,
      stencilZFail: THREE.DecrementWrapStencilOp,
      stencilZPass: THREE.KeepStencilOp,
    }),
  )
  return material
}

export function ensureMaskVolumeStencilMaterialState(material) {
  if (!material) {
    return
  }
  applyMaskMaterialDefaults(material)
  material.stencilWrite = true
  material.stencilRef = INSTANT_CUTOUT_STENCIL_REF
  material.stencilFunc = THREE.AlwaysStencilFunc
  material.stencilFail = THREE.KeepStencilOp
  material.stencilZPass = THREE.KeepStencilOp
  if (material.side === THREE.BackSide) {
    material.stencilZFail = THREE.IncrementWrapStencilOp
  } else {
    material.stencilZFail = THREE.DecrementWrapStencilOp
  }
  material.needsUpdate = true
}

/** @deprecated Use createInstantCutoutMaskBackMaterial */
export function createInstantCutoutMaskMaterial() {
  return createInstantCutoutMaskBackMaterial()
}

export function createDefaultBinMaterial() {
  return new THREE.MeshStandardMaterial({
    ...BIN_MATERIAL_BASE,
  })
}

/** Separate clone for multi-object volume-stencil blank color pass. */
export function createInstantCutoutBinMaterial() {
  const material = new THREE.MeshStandardMaterial({
    ...BIN_MATERIAL_BASE,
    transparent: false,
    visible: true,
  })
  ensureBinColorPassMaterialState(material)
  return material
}

export function ensureBinColorPassMaterialState(material) {
  if (!material) {
    return
  }
  material.visible = true
  material.transparent = false
  material.colorWrite = true
  material.depthTest = true
  material.depthWrite = false
  material.depthFunc = THREE.EqualDepth
  material.stencilWrite = true
  material.stencilRef = INSTANT_CUTOUT_STENCIL_REF
  material.stencilFunc = THREE.EqualStencilFunc
  material.stencilFail = THREE.KeepStencilOp
  material.stencilZFail = THREE.KeepStencilOp
  material.stencilZPass = THREE.KeepStencilOp
  material.needsUpdate = true
}

const DEPTH_FUNC_NAMES = new Map([
  [THREE.NeverDepth, 'NeverDepth'],
  [THREE.AlwaysDepth, 'AlwaysDepth'],
  [THREE.LessDepth, 'LessDepth'],
  [THREE.LessEqualDepth, 'LessEqualDepth'],
  [THREE.EqualDepth, 'EqualDepth'],
  [THREE.GreaterEqualDepth, 'GreaterEqualDepth'],
  [THREE.GreaterDepth, 'GreaterDepth'],
  [THREE.NotEqualDepth, 'NotEqualDepth'],
])

const STENCIL_FUNC_NAMES = new Map([
  [THREE.NeverStencilFunc, 'NeverStencilFunc'],
  [THREE.LessStencilFunc, 'LessStencilFunc'],
  [THREE.EqualStencilFunc, 'EqualStencilFunc'],
  [THREE.LessEqualStencilFunc, 'LessEqualStencilFunc'],
  [THREE.GreaterStencilFunc, 'GreaterStencilFunc'],
  [THREE.NotEqualStencilFunc, 'NotEqualStencilFunc'],
  [THREE.GreaterEqualStencilFunc, 'GreaterEqualStencilFunc'],
  [THREE.AlwaysStencilFunc, 'AlwaysStencilFunc'],
])

export function describeDepthFuncName(depthFunc) {
  return DEPTH_FUNC_NAMES.get(depthFunc) ?? `Unknown(${depthFunc})`
}

export function describeStencilFuncName(stencilFunc) {
  return STENCIL_FUNC_NAMES.get(stencilFunc) ?? `Unknown(${stencilFunc})`
}

export function buildInstantCutoutBinColorStateSnapshot(material) {
  if (!material) {
    return null
  }
  return {
    depthTest: material.depthTest ?? null,
    depthWrite: material.depthWrite ?? null,
    depthFunc: material.depthFunc ?? null,
    depthFuncName: describeDepthFuncName(material.depthFunc),
    stencilWrite: material.stencilWrite ?? null,
    stencilRef: material.stencilRef ?? null,
    stencilFunc: material.stencilFunc ?? null,
    stencilFuncName: describeStencilFuncName(material.stencilFunc),
    colorWrite: material.colorWrite ?? null,
    materialUuid: material.uuid ?? null,
  }
}

export function buildInstantCutoutMaskPassSnapshot(material) {
  if (!material) {
    return null
  }
  return {
    side: material.side === THREE.BackSide ? 'BackSide' : material.side === THREE.FrontSide ? 'FrontSide' : material.side,
    stencilFail: material.stencilFail ?? null,
    stencilZFail: material.stencilZFail ?? null,
    stencilZPass: material.stencilZPass ?? null,
    depthTest: material.depthTest ?? null,
    depthWrite: material.depthWrite ?? null,
    colorWrite: material.colorWrite ?? null,
  }
}

function isParentChainVisible(object) {
  let current = object
  while (current) {
    if (current.visible === false) {
      return false
    }
    current = current.parent
  }
  return true
}

function describeStencilMaterialState(material) {
  if (!material) {
    return null
  }
  return {
    materialVisible: material.visible ?? true,
    colorWrite: material.colorWrite ?? null,
    depthWrite: material.depthWrite ?? null,
    depthTest: material.depthTest ?? null,
    transparent: material.transparent ?? null,
    opaqueRenderList: material.transparent !== true,
    stencilWrite: material.stencilWrite ?? null,
    stencilRef: material.stencilRef ?? null,
    stencilFunc: material.stencilFunc ?? null,
    stencilFail: material.stencilFail ?? null,
    stencilZFail: material.stencilZFail ?? null,
    stencilZPass: material.stencilZPass ?? null,
  }
}

const INSTANT_CUTOUT_MASK_MESH_NAMES = new Set([
  'instant-cutout-mask-back',
  'instant-cutout-mask-front',
  /** @deprecated single-pass mask name */
  'instant-cutout-mask',
])

function collectInstantCutoutMaskMeshes(scene) {
  /** @type {Array<{ uuid: string, objectId: string | null, geometryUuid: string | null, worldPosition: [number, number, number], visible: boolean, colorWrite: boolean | null, stencilWrite: boolean | null }>} */
  const masks = []

  scene?.traverse?.((object) => {
    if (object.type !== 'Mesh' || object.name !== 'instant-cutout-mask-back') {
      return
    }

    const material = Array.isArray(object.material)
      ? object.material[0]
      : object.material
    const worldPosition = new THREE.Vector3()
    object.getWorldPosition(worldPosition)

    masks.push({
      uuid: object.uuid,
      objectId: object.userData?.objectId ?? null,
      geometryUuid: object.geometry?.uuid ?? null,
      worldPosition: [
        Number(worldPosition.x.toFixed(3)),
        Number(worldPosition.y.toFixed(3)),
        Number(worldPosition.z.toFixed(3)),
      ],
      visible: object.visible,
      colorWrite: material?.colorWrite ?? null,
      stencilWrite: material?.stencilWrite ?? null,
    })
  })

  return masks
}

function countInstantCutoutMaskBackMeshes(scene) {
  let count = 0
  scene?.traverse?.((object) => {
    if (object.type === 'Mesh' && object.name === 'instant-cutout-mask-back') {
      count += 1
    }
  })
  return count
}

function collectInstantCutoutMaskDebugEntries(scene, camera) {
  /** @type {Array<Record<string, unknown>>} */
  const entries = []

  scene?.traverse?.((object) => {
    if (object.type !== 'Mesh' || !INSTANT_CUTOUT_MASK_MESH_NAMES.has(object.name)) {
      return
    }

    const material = Array.isArray(object.material)
      ? object.material[0]
      : object.material
    const materialState = describeStencilMaterialState(material) ?? {}

    entries.push({
      objectId: object.userData?.objectId ?? null,
      meshUuid: object.uuid,
      geometryUuid: object.geometry?.uuid ?? null,
      meshVisible: object.visible,
      parentVisible: isParentChainVisible(object.parent),
      ...materialState,
      renderOrder: object.renderOrder ?? 0,
      layer: object.layers.mask,
      cameraLayerEnabled: camera ? camera.layers.test(object.layers) : null,
    })
  })

  return entries
}

function findVisibleBlankMesh(scene) {
  /** @type {THREE.Mesh | null} */
  let blankMesh = null

  scene?.traverse?.((object) => {
    if (blankMesh || object.type !== 'Mesh' || object.name !== 'gridfinity-blank') {
      return
    }
    if (!isObjectSceneVisible(object)) {
      return
    }
    blankMesh = object
  })

  return blankMesh
}

function findMultiObjectBlankMaterial(scene) {
  let blankMaterial = null

  scene?.traverse?.((object) => {
    if (blankMaterial || object.type !== 'Mesh' || object.name !== 'gridfinity-blank') {
      return
    }
    if (!isObjectSceneVisible(object)) {
      return
    }
    blankMaterial = Array.isArray(object.material)
      ? object.material[0]
      : object.material
  })

  return blankMaterial
}

const loggedMaskUnavailableKeys = new Set()

export function logInstantCutoutMaskUnavailable({ objectId, reason = 'unknown' } = {}) {
  if (!import.meta.env.DEV || !objectId) {
    return
  }
  const key = `${objectId}:${reason}`
  if (loggedMaskUnavailableKeys.has(key)) {
    return
  }
  loggedMaskUnavailableKeys.add(key)
  console.warn('[instant-cutout-mask-unavailable]', { objectId, reason })
}

export function resetInstantCutoutMaskDiagnosticsForTests() {
  loggedMaskUnavailableKeys.clear()
}

export function getInstantCutoutConfigSnapshot({
  gl = null,
  scene = null,
  enabledObjectCount = 0,
} = {}) {
  const visibleBins = collectVisibleBinMeshes(scene)
  const maskMeshes = collectInstantCutoutMaskMeshes(scene)
  const blankMaterial = findMultiObjectBlankMaterial(scene)
  const maskMaterial = createInstantCutoutMaskMaterial()
  const binMaterial = createInstantCutoutBinMaterial()

  return {
    stencilAvailable: isStencilBufferSupported(gl),
    enabledObjectCount,
    maskCount: maskMeshes.length,
    visibleBinCount: visibleBins.length,
    visibleBins,
    multiBlankUsesStencilMaterial: isBlankStencilMaterial(blankMaterial),
    blankMaterialStencilWrite: blankMaterial?.stencilWrite ?? null,
    blankMaterialStencilFunc: blankMaterial?.stencilFunc ?? null,
    cavityMeshesEnabled: false,
    maskColorWrite: maskMaterial.colorWrite,
    maskDepthWrite: maskMaterial.depthWrite,
    maskStencilWrite: maskMaterial.stencilWrite,
    binStencilFunc: binMaterial.stencilFunc,
  }
}

export function getInstantCutoutMaskStateSnapshot({
  gl = null,
  scene = null,
  enabledObjectCount = 0,
  closedProxyCount = 0,
} = {}) {
  const maskMeshes = collectInstantCutoutMaskMeshes(scene)
  const blankMaterial = findMultiObjectBlankMaterial(scene)
  const visibleBins = collectVisibleBinMeshes(scene)

  return {
    enabledObjectCount,
    maskCount: maskMeshes.length,
    maskGeometryUuids: maskMeshes.map((entry) => entry.geometryUuid),
    maskWorldPositions: maskMeshes.map((entry) => entry.worldPosition),
    stencilAvailable: isStencilBufferSupported(gl),
    blankMaterialUuid: blankMaterial?.uuid ?? null,
    blankMaterialStencilWrite: blankMaterial?.stencilWrite ?? null,
    blankMaterialStencilFunc: blankMaterial?.stencilFunc ?? null,
    visibleBinCount: visibleBins.length,
    closedProxyCount,
  }
}

export function buildInstantCutoutMaskStateFingerprint(snapshot = {}) {
  const sortedGeometryUuids = [...(snapshot.maskGeometryUuids ?? [])].sort()
  const sortedPositions = [...(snapshot.maskWorldPositions ?? [])]
    .map((entry) =>
      entry.map((value) => Number(Number(value).toFixed(3))).join(','),
    )
    .sort()

  return JSON.stringify({
    enabledObjectCount: snapshot.enabledObjectCount ?? null,
    maskCount: snapshot.maskCount ?? null,
    closedProxyCount: snapshot.closedProxyCount ?? null,
    stencilAvailable: snapshot.stencilAvailable ?? null,
    visibleBinCount: snapshot.visibleBinCount ?? null,
    blankMaterialUuid: snapshot.blankMaterialUuid ?? null,
    blankMaterialStencilFunc: snapshot.blankMaterialStencilFunc ?? null,
    maskGeometryUuids: sortedGeometryUuids,
    maskWorldPositions: sortedPositions,
  })
}

/**
 * One-time multi-object instant cutout diagnostic snapshot.
 */
export function buildInstantCutoutStencilDebugSnapshot({
  gl = null,
  scene = null,
  camera = null,
  componentMounted = false,
  enabledObjectCount = 0,
  closedProxyCount = 0,
} = {}) {
  const masks = collectInstantCutoutMaskDebugEntries(scene, camera)
  const maskMeshCount = countInstantCutoutMaskBackMeshes(scene)
  const blankMesh = findVisibleBlankMesh(scene)
  const blankMaterial = blankMesh
    ? (Array.isArray(blankMesh.material) ? blankMesh.material[0] : blankMesh.material)
    : null
  const blankState = describeStencilMaterialState(blankMaterial) ?? {}

  return {
    componentMounted,
    enabledObjectCount,
    closedProxyCount,
    maskMeshCount,
    rendererStencilAvailable: isStencilBufferSupported(gl),
    rendererAutoClear: gl?.autoClear ?? null,
    rendererAutoClearStencil: gl?.autoClearStencil ?? null,
    blankMeshUuid: blankMesh?.uuid ?? null,
    blankMaterialUuid: blankMaterial?.uuid ?? null,
    blankMaterialType: blankMaterial?.type ?? null,
    blankMaterialVisible: blankMaterial?.visible ?? null,
    blankColorWrite: blankState.colorWrite ?? null,
    blankDepthWrite: blankState.depthWrite ?? null,
    blankDepthTest: blankState.depthTest ?? null,
    blankStencilWrite: blankState.stencilWrite ?? null,
    blankStencilRef: blankState.stencilRef ?? null,
    blankStencilFunc: blankState.stencilFunc ?? null,
    blankStencilFail: blankState.stencilFail ?? null,
    blankStencilZFail: blankState.stencilZFail ?? null,
    blankStencilZPass: blankState.stencilZPass ?? null,
    blankRenderOrder: blankMesh?.renderOrder ?? null,
    masks,
  }
}

export function buildInstantCutoutDebugSnapshot({
  gl = null,
  scene = null,
  enabledObjectCount = 0,
  enabledObjectIds = [],
  closedProxyCount = 0,
  eligibleObjectCount = 0,
  componentMounted = false,
  masksReady = false,
  manualRenderPassActive = false,
} = {}) {
  const maskMeshes = collectInstantCutoutMaskMeshes(scene)
  const masksWithGeometry = maskMeshes.filter((entry) => Boolean(entry.geometryUuid))
  const blankMaterial = findMultiObjectBlankMaterial(scene)
  const visibleBins = collectVisibleBinMeshes(scene)
  const blankMeshFound = visibleBins.some((entry) => entry.name === 'gridfinity-blank')
  const objectsMissingProxy = Math.max(
    0,
    eligibleObjectCount - closedProxyCount,
  )

  return {
    isMultiObjectEditor: enabledObjectCount >= 2,
    componentMounted,
    stencilAvailable: isStencilBufferSupported(gl),
    enabledObjectCount,
    enabledObjectIds,
    eligibleObjectCount,
    maskMeshCount: maskMeshes.length,
    closedProxyCount,
    objectsMissingProxy,
    masksReady,
    masksWithGeometry: masksWithGeometry.length,
    masksVisibleInScene: maskMeshes.filter((entry) => entry.visible !== false).length,
    masksColorWrite: maskMeshes.map((entry) => entry.colorWrite),
    masksStencilWrite: maskMeshes.map((entry) => entry.stencilWrite),
    blankMeshFound,
    blankUsesStencilMaterial: isBlankStencilMaterial(blankMaterial),
    blankMaterialUuid: blankMaterial?.uuid ?? null,
    blankStencilWrite: blankMaterial?.stencilWrite ?? null,
    blankStencilFunc: blankMaterial?.stencilFunc ?? null,
    rendererAutoClear: gl?.autoClear ?? null,
    manualRenderPassActive,
    maskWorldPositions: maskMeshes.map((entry) => entry.worldPosition),
  }
}

export function mapClosedProxySource(source) {
  switch (source) {
    case 'cached-exact':
      return 'cached-exact'
    case 'worker-normalized':
    case 'normalized-worker':
      return 'normalized-worker'
    case 'lightweight-repair':
      return 'lightweight-repair'
    case 'voxel-proxy':
    case 'voxel-fallback':
      return 'voxel-fallback'
    case 'convex-fallback':
      return 'fallback'
    default:
      return 'unavailable'
  }
}

const loggedObjectProxyKeys = new Set()

export function logInstantCutoutObjectProxyReport({
  objectId,
  guideAvailable = false,
  exactCutterStatus = 'not-requested',
  displayProxyStatus = 'failed',
  displayProxySource = 'unavailable',
  sourceTriangleCount = 0,
  proxyTriangleCount = 0,
  boundaryLoopCount = 0,
  buildMs = 0,
  guideGeometryUuid = null,
  closedProxyGeometryUuid = null,
  parentUuid = null,
  guideWorldPosition = null,
  maskWorldPosition = null,
} = {}) {
  if (!import.meta.env.DEV || !objectId) {
    return
  }
  const key = `${objectId}:${closedProxyGeometryUuid ?? 'none'}:${displayProxySource}:${displayProxyStatus}`
  if (loggedObjectProxyKeys.has(key)) {
    return
  }
  loggedObjectProxyKeys.add(key)
  console.info('[instant-cutout-object-proxy]', {
    objectId,
    guideAvailable,
    exactCutterStatus,
    displayProxyStatus,
    displayProxySource: mapClosedProxySource(displayProxySource),
    sourceTriangleCount,
    proxyTriangleCount,
    boundaryLoopCount,
    buildMs,
    guideGeometryUuid,
    closedProxyGeometryUuid,
    parentUuid,
    guideWorldPosition,
    maskWorldPosition,
  })
}

export function resetInstantCutoutObjectProxyDiagnosticsForTests() {
  loggedObjectProxyKeys.clear()
}

export function getEditorBinRenderPolicySnapshot({
  scene = null,
  enabledObjectCount = 1,
  instantCutoutMounted = false,
  exactResultGeometry = null,
  blankGeometry = null,
  exactResultStale = false,
  exactResultFingerprint = null,
  currentCutoutFingerprint = null,
  isDragging = false,
  isGenerating = false,
  geometryMode = null,
  generationFailed = false,
  blankRequestPending = false,
  blankGenerationFailed = false,
  blankCacheKey = null,
  blankRequestId = null,
  blankError = null,
  loadingElapsedMs = 0,
  stuckTimeoutMs = EDITOR_BIN_BLANK_STUCK_MS,
} = {}) {
  const visibleBins = collectVisibleBinMeshes(scene)
  let visibleGuideCount = 0
  let visibleMaskCount = 0
  let visibleCavityCount = 0
  let binMaterialHasStencilState = false
  let singleExactResultVisible = false

  scene?.traverse?.((object) => {
    if (!isObjectSceneVisible(object)) {
      return
    }

    if (object.name === 'instant-cutout-mask-back') {
      visibleMaskCount += 1
    } else if (object.name === 'instant-cutout-mask') {
      visibleMaskCount += 1
    } else if (object.name === 'instant-cutout-cavity') {
      visibleCavityCount += 1
    } else if (object.name === 'object-guide-mesh') {
      visibleGuideCount += 1
    }
  })

  for (const bin of visibleBins) {
    if (bin.source === 'exact-result') {
      singleExactResultVisible = true
    }
    if (bin.hasStencilState) {
      binMaterialHasStencilState = true
    }
  }

  const policyReport = buildEditorBinRenderPolicyReport({
    enabledObjectCount,
    exactResultGeometry,
    blankGeometry,
    exactResultStale,
    exactResultFingerprint,
    currentCutoutFingerprint,
    isDragging,
    isGenerating,
    geometryMode,
    generationFailed,
    scene,
  })

  const retainedGeometryExists =
    policyReport.retainedGeometryExists === true ||
    policyReport.selectedRenderSource === 'single-retained-exact' ||
    (Boolean(policyReport.editorBinGeometryUsable) &&
      !policyReport.blankGeometryExists &&
      !policyReport.exactResultIsCurrent &&
      policyReport.exactResultExists)

  const policyState = classifyEditorBinPolicyState({
    enabledObjectCount,
    selectedRenderSource: policyReport.selectedRenderSource,
    exactResultStatus: policyReport.exactResultStatus,
    exactResultExists: policyReport.exactResultExists,
    blankGeometryExists: policyReport.blankGeometryExists,
    retainedGeometryExists,
    blankRequestPending,
    blankGenerationFailed,
    visibleBinCount: visibleBins.length,
    loadingElapsedMs,
    stuckTimeoutMs,
  })

  return {
    ...policyReport,
    retainedGeometryExists,
    blankRequestPending,
    blankGenerationFailed,
    blankCacheKey,
    blankRequestId,
    blankError,
    policyState,
    instantCutoutMounted,
    visibleBinCount: visibleBins.length,
    visibleBins,
    visibleGuideCount,
    visibleMaskCount,
    visibleCavityCount,
    binMaterialHasStencilState,
    singleExactResultVisible,
  }
}

/** @deprecated Use getEditorBinRenderPolicySnapshot */
export function getSingleObjectRenderPolicySnapshot(options = {}) {
  return getEditorBinRenderPolicySnapshot(options)
}

import * as THREE from 'three'
import {
  INSTANT_CUTOUT_STENCIL_REF,
  buildInstantCutoutMaskPassSnapshot,
  ensureBinColorPassMaterialState,
  ensureMaskVolumeStencilMaterialState,
} from './instantCutoutMaterials.js'
import { diagnosticsEnabled } from '../diagnostics/gridfinityDiagnostics.js'

/** Scene layers for the controlled multi-object volume pass. */
export const INSTANT_CUTOUT_LAYERS = {
  NORMAL: 0,
  BIN_DEPTH: 1,
  CUTTER_STENCIL: 2,
  BIN_COLOR: 3,
}

export const INSTANT_CUTOUT_PRODUCTION_USE_FRAME_PRIORITY = 1

const MASK_MESH_NAMES = new Set([
  'instant-cutout-mask-back',
  'instant-cutout-mask-front',
  'instant-cutout-mask',
])

const binDepthPrepassMaterialCache = new Map()
let productionFrameCounter = 0
let stencilClassifyDiagnosticRendered = false

const loggedRenderOwnerKeys = new Set()
const loggedProductionDiagnosticKeys = new Set()
const loggedBinColorStateKeys = new Set()
const loggedGeometryKeys = new Set()
const loggedMaskPassKeys = new Set()
const loggedWorkspaceRenderOwnerKeys = new Set()

function isInstantCutoutStencilClassifyDiagnosticActive() {
  return (
    import.meta.env?.DEV &&
    import.meta.env.VITE_INSTANT_CUTOUT_STENCIL_CLASSIFY === '1'
  )
}

function getBinDepthPrepassMaterialFallback(side = THREE.FrontSide) {
  return new THREE.MeshBasicMaterial({
    colorWrite: false,
    depthWrite: true,
    depthTest: true,
    stencilWrite: false,
    side,
    name: 'instant-cutout-bin-depth-prepass-fallback',
  })
}

function getBinDepthPrepassMaterial(sourceMaterial) {
  const side = sourceMaterial?.side ?? THREE.FrontSide
  if (!sourceMaterial?.clone) {
    return getBinDepthPrepassMaterialFallback(side)
  }

  let depthMaterial = binDepthPrepassMaterialCache.get(sourceMaterial.uuid)
  if (!depthMaterial) {
    depthMaterial = sourceMaterial.clone()
    depthMaterial.name = 'instant-cutout-bin-depth-prepass'
    binDepthPrepassMaterialCache.set(sourceMaterial.uuid, depthMaterial)
  }

  depthMaterial.side = side
  depthMaterial.visible = sourceMaterial.visible ?? true
  depthMaterial.colorWrite = false
  depthMaterial.depthWrite = true
  depthMaterial.depthTest = true
  depthMaterial.stencilWrite = false
  depthMaterial.needsUpdate = true
  return depthMaterial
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
  return true
}

function buildMaskPassLabel(prefix, mesh) {
  const objectId = mesh?.userData?.objectId
  return `${prefix}:${objectId ?? mesh?.uuid ?? 'unknown'}`
}

function buildColorPassMaterialSnapshot(material) {
  if (!material) {
    return null
  }
  return {
    colorPassMaterialUuid: material.uuid ?? null,
    colorPassDepthTest: material.depthTest ?? null,
    colorPassDepthWrite: material.depthWrite ?? null,
    colorPassDepthFunc: material.depthFunc ?? null,
    colorPassStencilWrite: material.stencilWrite ?? null,
    colorPassStencilRef: material.stencilRef ?? null,
    colorPassStencilFunc: material.stencilFunc ?? null,
  }
}

export function findVisibleGridfinityBlankMesh(scene) {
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

export function collectInstantCutoutVolumeMaskMeshes(scene) {
  /** @type {{ back: THREE.Mesh[], front: THREE.Mesh[] }} */
  const masks = { back: [], front: [] }
  scene?.traverse?.((object) => {
    if (object.type !== 'Mesh' || !isObjectSceneVisible(object)) {
      return
    }
    if (object.name === 'instant-cutout-mask-back') {
      masks.back.push(object)
    } else if (object.name === 'instant-cutout-mask-front') {
      masks.front.push(object)
    }
  })
  return masks
}

export function configureCutterStencilMeshLayers(mesh) {
  if (!mesh?.layers) {
    return
  }
  mesh.layers.disable(INSTANT_CUTOUT_LAYERS.NORMAL)
  mesh.layers.enable(INSTANT_CUTOUT_LAYERS.CUTTER_STENCIL)
}

export function configureBlankMeshForVolumePass(blankMesh) {
  if (!blankMesh?.layers) {
    return
  }
  blankMesh.layers.disable(INSTANT_CUTOUT_LAYERS.NORMAL)
  blankMesh.layers.enable(INSTANT_CUTOUT_LAYERS.BIN_DEPTH)
  blankMesh.layers.enable(INSTANT_CUTOUT_LAYERS.BIN_COLOR)
}

export function restoreObjectToNormalLayer(object) {
  if (!object?.layers) {
    return
  }
  object.layers.disable(INSTANT_CUTOUT_LAYERS.BIN_DEPTH)
  object.layers.disable(INSTANT_CUTOUT_LAYERS.BIN_COLOR)
  object.layers.disable(INSTANT_CUTOUT_LAYERS.CUTTER_STENCIL)
  object.layers.enable(INSTANT_CUTOUT_LAYERS.NORMAL)
}

export function countVisibleCavityMeshes(scene) {
  let count = 0
  scene?.traverse?.((object) => {
    if (object.type !== 'Mesh' || !isObjectSceneVisible(object)) {
      return
    }
    if (object.name === 'instant-cutout-cavity') {
      count += 1
    }
  })
  return count
}

export function countAutomaticBinRenders(scene) {
  let count = 0
  scene?.traverse?.((object) => {
    if (object.type !== 'Mesh' || object.name !== 'gridfinity-blank') {
      return
    }
    if (!isObjectSceneVisible(object)) {
      return
    }
    if (object.layers.isEnabled(INSTANT_CUTOUT_LAYERS.NORMAL)) {
      count += 1
    }
  })
  return count
}

export function countAutomaticMaskRenders(scene) {
  let count = 0
  scene?.traverse?.((object) => {
    if (object.type !== 'Mesh' || !MASK_MESH_NAMES.has(object.name)) {
      return
    }
    if (!isObjectSceneVisible(object)) {
      return
    }
    if (object.layers.isEnabled(INSTANT_CUTOUT_LAYERS.NORMAL)) {
      count += 1
    }
  })
  return count
}

function applySingleCutterDevIsolation(masks) {
  if (
    !import.meta.env?.DEV ||
    import.meta.env.VITE_INSTANT_CUTOUT_SINGLE_CUTTER !== '1'
  ) {
    return () => {}
  }

  const hidden = []
  for (let index = 1; index < masks.back.length; index += 1) {
    hidden.push(masks.back[index], masks.front[index])
  }
  for (const mesh of hidden) {
    if (mesh) {
      mesh.visible = false
    }
  }
  return () => {
    for (const mesh of hidden) {
      if (mesh) {
        mesh.visible = true
      }
    }
  }
}

function logMaskPassConfigurationOnce(masks) {
  if (!diagnosticsEnabled) {
    return
  }
  const key = `${masks.back.length}:${masks.front.length}`
  if (loggedMaskPassKeys.has(key)) {
    return
  }
  loggedMaskPassKeys.add(key)
  const backMaterial = masks.back[0]
    ? Array.isArray(masks.back[0].material)
      ? masks.back[0].material[0]
      : masks.back[0].material
    : null
  const frontMaterial = masks.front[0]
    ? Array.isArray(masks.front[0].material)
      ? masks.front[0].material[0]
      : masks.front[0].material
    : null
  console.info('[instant-cutout-mask-pass-config]', {
    backPass: buildInstantCutoutMaskPassSnapshot(backMaterial),
    frontPass: buildInstantCutoutMaskPassSnapshot(frontMaterial),
  })
}

/**
 * Controlled multi-object volume pass:
 * clear → bin depth → cutter stencil (z-fail) → bin color (stencil === 0) → normal scene.
 */
export function executeInstantCutoutVolumePass({
  renderer,
  scene,
  camera,
  masksReady = false,
  enabledObjectCount = 0,
}) {
  const stats = {
    productionPassExecuted: false,
    enabledObjectCount,
    frameId: productionFrameCounter,
    stencilClearCount: 0,
    binDepthPrepassCount: 0,
    backFaceDrawCount: 0,
    frontFaceDrawCount: 0,
    binColorDrawCount: 0,
    normalSceneDrawCount: 0,
    binDepthPrepassRendered: false,
    backFacePassCount: 0,
    frontFacePassCount: 0,
    binColorPassRendered: false,
    stencilRefForBin: INSTANT_CUTOUT_STENCIL_REF,
    stencilFuncForBin: THREE.EqualStencilFunc,
    stencilClearsThisFrame: 0,
    depthClearsAfterPrepass: 0,
    visibleCavityMeshCount: countVisibleCavityMeshes(scene),
    automaticBinRenderCount: countAutomaticBinRenders(scene),
    automaticMaskRenderCount: countAutomaticMaskRenders(scene),
    passOrder: [],
    stencilClassifyDiagnosticRendered: false,
    editorBinMeshUuid: null,
    editorBinGeometryUuid: null,
    productionColorPassMeshUuid: null,
    productionColorGeometryUuid: null,
    normalSceneBinVisible: null,
    ...buildColorPassMaterialSnapshot(null),
  }

  if (!renderer || !scene || !camera || !masksReady) {
    return stats
  }

  const blankMesh = findVisibleGridfinityBlankMesh(scene)
  const masks = collectInstantCutoutVolumeMaskMeshes(scene)
  if (!blankMesh || masks.back.length === 0) {
    return stats
  }

  productionFrameCounter += 1
  stats.frameId = productionFrameCounter
  stats.productionPassExecuted = true

  const savedAutoClear = renderer.autoClear
  const savedCameraLayers = camera.layers.mask
  const savedBlankMaterial = blankMesh.material
  const primaryBlankMaterial = Array.isArray(savedBlankMaterial)
    ? savedBlankMaterial[0]
    : savedBlankMaterial
  const passOrder = ['clear']

  stats.editorBinMeshUuid = blankMesh.uuid ?? null
  stats.editorBinGeometryUuid = blankMesh.geometry?.uuid ?? null
  stats.productionColorPassMeshUuid = blankMesh.uuid ?? null
  stats.productionColorGeometryUuid = blankMesh.geometry?.uuid ?? null
  stats.normalSceneBinVisible = blankMesh.layers.isEnabled(
    INSTANT_CUTOUT_LAYERS.NORMAL,
  )

  for (const mesh of [...masks.back, ...masks.front]) {
    const material = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material
    ensureMaskVolumeStencilMaterialState(material)
    material.depthTest = true
    material.depthWrite = false
    material.colorWrite = false
  }

  configureBlankMeshForVolumePass(blankMesh)
  logMaskPassConfigurationOnce(masks)
  const restoreSingleCutter = applySingleCutterDevIsolation(masks)

  try {
    renderer.autoClear = false
    renderer.clear(true, true, true)
    stats.stencilClearCount = 1
    stats.stencilClearsThisFrame = 1

    if (
      import.meta.env?.DEV &&
      import.meta.env.VITE_INSTANT_CUTOUT_BIN_DEPTH_ONLY === '1'
    ) {
      passOrder.push('bin-depth')
      blankMesh.material = getBinDepthPrepassMaterial(primaryBlankMaterial)
      camera.layers.disableAll()
      camera.layers.enable(INSTANT_CUTOUT_LAYERS.BIN_DEPTH)
      renderer.render(scene, camera)
      stats.binDepthPrepassCount = 1
      stats.binDepthPrepassRendered = true
      stats.passOrder = passOrder
      return stats
    }

    passOrder.push('bin-depth')
    blankMesh.material = getBinDepthPrepassMaterial(primaryBlankMaterial)
    camera.layers.disableAll()
    camera.layers.enable(INSTANT_CUTOUT_LAYERS.BIN_DEPTH)
    renderer.render(scene, camera)
    stats.binDepthPrepassCount = 1
    stats.binDepthPrepassRendered = true
    const depthGeometryUuid = blankMesh.geometry?.uuid ?? null

    for (const mesh of masks.back) {
      passOrder.push(buildMaskPassLabel('mask-back', mesh))
    }
    for (const mesh of masks.front) {
      passOrder.push(buildMaskPassLabel('mask-front', mesh))
    }

    camera.layers.disableAll()
    camera.layers.enable(INSTANT_CUTOUT_LAYERS.CUTTER_STENCIL)
    renderer.render(scene, camera)
    stats.backFaceDrawCount = masks.back.length
    stats.frontFaceDrawCount = masks.front.length
    stats.backFacePassCount = masks.back.length
    stats.frontFacePassCount = masks.front.length

    blankMesh.material = savedBlankMaterial
    if (primaryBlankMaterial) {
      if (
        isInstantCutoutStencilClassifyDiagnosticActive() &&
        !stencilClassifyDiagnosticRendered
      ) {
        ensureBinColorPassMaterialState(primaryBlankMaterial)
        primaryBlankMaterial.color.set(0xff00ff)
        primaryBlankMaterial.stencilFunc = THREE.NotEqualStencilFunc
        primaryBlankMaterial.stencilRef = INSTANT_CUTOUT_STENCIL_REF
        camera.layers.disableAll()
        camera.layers.enable(INSTANT_CUTOUT_LAYERS.BIN_COLOR)
        renderer.render(scene, camera)
        stencilClassifyDiagnosticRendered = true
        stats.stencilClassifyDiagnosticRendered = true
        passOrder.push('bin-color-stencil-classify')
        ensureBinColorPassMaterialState(primaryBlankMaterial)
      }

      ensureBinColorPassMaterialState(primaryBlankMaterial)
      Object.assign(stats, buildColorPassMaterialSnapshot(primaryBlankMaterial))

      if (depthGeometryUuid && blankMesh.geometry?.uuid !== depthGeometryUuid) {
        console.warn('[instant-cutout-bin-geometry-parity] color geometry changed between passes', {
          depthGeometryUuid,
          colorGeometryUuid: blankMesh.geometry?.uuid ?? null,
        })
      }
    }

    passOrder.push('bin-color')
    camera.layers.disableAll()
    camera.layers.enable(INSTANT_CUTOUT_LAYERS.BIN_COLOR)
    renderer.render(scene, camera)
    stats.binColorDrawCount = 1
    stats.binColorPassRendered = true
    stats.stencilRefForBin = primaryBlankMaterial?.stencilRef ?? INSTANT_CUTOUT_STENCIL_REF
    stats.stencilFuncForBin = primaryBlankMaterial?.stencilFunc ?? THREE.EqualStencilFunc

    passOrder.push('normal-scene')
    camera.layers.disableAll()
    camera.layers.enable(INSTANT_CUTOUT_LAYERS.NORMAL)
    renderer.render(scene, camera)
    stats.normalSceneDrawCount = 1
    stats.passOrder = passOrder
  } finally {
    blankMesh.material = savedBlankMaterial
    camera.layers.mask = savedCameraLayers
    renderer.autoClear = savedAutoClear
    restoreSingleCutter()
    stats.visibleCavityMeshCount = countVisibleCavityMeshes(scene)
    stats.automaticBinRenderCount = countAutomaticBinRenders(scene)
    stats.automaticMaskRenderCount = countAutomaticMaskRenders(scene)
    stats.normalSceneBinVisible = blankMesh.layers.isEnabled(
      INSTANT_CUTOUT_LAYERS.NORMAL,
    )
  }

  return stats
}

export function restoreInstantCutoutVolumePassScene(scene, renderer) {
  if (renderer) {
    renderer.autoClear = true
  }
  scene?.traverse?.((object) => {
    if (object.type !== 'Mesh') {
      return
    }
    if (
      object.name === 'gridfinity-blank' ||
      MASK_MESH_NAMES.has(object.name)
    ) {
      restoreObjectToNormalLayer(object)
    }
  })
}

export function runInstantCutoutFallbackRender({ renderer, scene, camera }) {
  if (!renderer || !scene || !camera) {
    return
  }
  restoreInstantCutoutVolumePassScene(scene, renderer)
  renderer.autoClear = true
  renderer.render(scene, camera)
}

export function logWorkspaceRenderOwnerOnce(ownerState = {}) {
  if (!diagnosticsEnabled) {
    return
  }

  const key = JSON.stringify({
    enabledObjectCount: ownerState.enabledObjectCount ?? null,
    isMultiObjectEditor: ownerState.isMultiObjectEditor ?? null,
    instantCutoutOwnerMounted: ownerState.instantCutoutOwnerMounted ?? null,
    positivePriorityOwnerCount: ownerState.positivePriorityOwnerCount ?? null,
    renderMode: ownerState.renderMode ?? null,
    fallbackRenderUsed: ownerState.fallbackRenderUsed ?? null,
  })

  if (loggedWorkspaceRenderOwnerKeys.size > 50) {
    loggedWorkspaceRenderOwnerKeys.clear()
  }

  if (loggedWorkspaceRenderOwnerKeys.has(key)) {
    return
  }
  loggedWorkspaceRenderOwnerKeys.add(key)
  console.info('[workspace-render-owner]', ownerState)
}

export function logInstantCutoutRenderOwnerOnce(ownerState = {}) {
  if (!diagnosticsEnabled) {
    return
  }

  const key = [
    ownerState.isMultiObjectEditor,
    ownerState.ownerMounted,
    ownerState.productionPassActive,
    ownerState.maskCount,
    ownerState.binMeshAvailable,
    ownerState.masksReady,
    ownerState.enabledObjectCount,
  ].join(':')

  if (loggedRenderOwnerKeys.has(key)) {
    return
  }
  loggedRenderOwnerKeys.add(key)
  console.info('[instant-cutout-render-owner]', ownerState)
}

export function logInstantCutoutProductionDiagnosticsOnce(stats = {}) {
  if (!diagnosticsEnabled || !stats.productionPassExecuted) {
    return
  }

  const key = [
    stats.enabledObjectCount,
    stats.backFaceDrawCount,
    stats.frontFaceDrawCount,
    stats.binColorDrawCount,
    stats.automaticBinRenderCount,
    stats.automaticMaskRenderCount,
    stats.stencilClassifyDiagnosticRendered,
    stats.colorPassMaterialUuid,
  ].join(':')

  if (loggedProductionDiagnosticKeys.has(key)) {
    return
  }
  loggedProductionDiagnosticKeys.add(key)

  console.info('[instant-cutout-volume-pass]', {
    enabledObjectCount: stats.enabledObjectCount,
    productionPassExecuted: stats.productionPassExecuted,
    frameId: stats.frameId,
    stencilClearCount: stats.stencilClearCount,
    binDepthPrepassCount: stats.binDepthPrepassCount,
    backFaceDrawCount: stats.backFaceDrawCount,
    frontFaceDrawCount: stats.frontFaceDrawCount,
    binColorDrawCount: stats.binColorDrawCount,
    normalSceneDrawCount: stats.normalSceneDrawCount,
    automaticBinRenderCount: stats.automaticBinRenderCount,
    automaticMaskRenderCount: stats.automaticMaskRenderCount,
    binDepthPrepassRendered: stats.binDepthPrepassRendered,
    backFacePassCount: stats.backFacePassCount,
    frontFacePassCount: stats.frontFacePassCount,
    binColorPassRendered: stats.binColorPassRendered,
    stencilClearsThisFrame: stats.stencilClearsThisFrame,
    depthClearsAfterPrepass: stats.depthClearsAfterPrepass,
    stencilRefForBin: stats.stencilRefForBin,
    stencilFuncForBin: stats.stencilFuncForBin,
  })

  console.info('[instant-cutout-pass-order]', stats.passOrder)

  console.info('[instant-cutout-color-pass-material]', {
    editorBinMeshUuid: stats.editorBinMeshUuid,
    editorBinGeometryUuid: stats.editorBinGeometryUuid,
    productionColorPassMeshUuid: stats.productionColorPassMeshUuid,
    productionColorGeometryUuid: stats.productionColorGeometryUuid,
    normalSceneBinVisible: stats.normalSceneBinVisible,
    colorPassMaterialUuid: stats.colorPassMaterialUuid,
    colorPassDepthTest: stats.colorPassDepthTest,
    colorPassDepthWrite: stats.colorPassDepthWrite,
    colorPassDepthFunc: stats.colorPassDepthFunc,
    colorPassStencilWrite: stats.colorPassStencilWrite,
    colorPassStencilRef: stats.colorPassStencilRef,
    colorPassStencilFunc: stats.colorPassStencilFunc,
  })

  if (stats.stencilClassifyDiagnosticRendered) {
    console.info('[instant-cutout-stencil-classify]', {
      rendered: true,
      interpretation:
        'Diagnostic NotEqualStencilFunc pass rendered once; production bin color follows in the same frame.',
    })
  }

  const materialUuid = stats.colorPassMaterialUuid
  if (materialUuid && !loggedBinColorStateKeys.has(materialUuid)) {
    loggedBinColorStateKeys.add(materialUuid)
    console.info('[instant-cutout-bin-color-state]', {
      depthTest: stats.colorPassDepthTest,
      depthWrite: stats.colorPassDepthWrite,
      depthFunc: stats.colorPassDepthFunc,
      stencilWrite: stats.colorPassStencilWrite,
      stencilRef: stats.colorPassStencilRef,
      stencilFunc: stats.colorPassStencilFunc,
      colorWrite: true,
      materialUuid,
    })
  }

  const geometryUuid = stats.editorBinGeometryUuid
  if (geometryUuid && !loggedGeometryKeys.has(geometryUuid)) {
    loggedGeometryKeys.add(geometryUuid)
    console.info('[instant-cutout-bin-geometry-parity]', {
      depthGeometryUuid: geometryUuid,
      colorGeometryUuid: stats.productionColorGeometryUuid,
      matricesEqual: stats.editorBinGeometryUuid === stats.productionColorGeometryUuid,
      depthSide: 'FrontSide',
      colorSide: 'FrontSide',
    })
  }
}

/** @deprecated Use logInstantCutoutProductionDiagnosticsOnce */
export function logInstantCutoutVolumePassOnce(stats) {
  logInstantCutoutProductionDiagnosticsOnce(stats)
}

export function resetInstantCutoutVolumePassDiagnosticsForTests() {
  productionFrameCounter = 0
  stencilClassifyDiagnosticRendered = false
  loggedRenderOwnerKeys.clear()
  loggedProductionDiagnosticKeys.clear()
  loggedBinColorStateKeys.clear()
  loggedGeometryKeys.clear()
  loggedMaskPassKeys.clear()
  loggedWorkspaceRenderOwnerKeys.clear()
  binDepthPrepassMaterialCache.clear()
}

import { memo, useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import {
  coerceEditorBinRenderSource,
  isUsableBinGeometry,
  resolveActiveBinGeometry,
} from '../../lib/booleanCutout/editorBinRenderPolicy.js'
import {
  createDefaultBinMaterial,
  createInstantCutoutBinMaterial,
  INSTANT_CUTOUT_RENDER_ORDER,
  INSTANT_CUTOUT_STENCIL_REF,
  isInstantCutoutBlankStencilTestActive,
} from '../../lib/booleanCutout/instantCutoutMaterials.js'
import {
  recordBinMount,
  recordBinRender,
  recordGeometrySwap,
} from '../../lib/performance/editorRenderPerf.js'
import {
  isInitialUploadTimelineActive,
  notifyInitialUploadExactRendered,
} from '../../lib/booleanCutout/initialUploadTimelineDiagnostics.js'

const EMPTY_GEOMETRY = new THREE.BufferGeometry()

function noopRaycast() {}

function resolveMeshName(renderSource) {
  return renderSource === 'single-exact' || renderSource === 'single-retained-exact'
    ? 'boolean-cutout-result'
    : 'gridfinity-blank'
}

function createNormalBinMaterial() {
  const material = createDefaultBinMaterial()
  material.visible = true
  material.colorWrite = true
  material.depthWrite = true
  material.depthTest = true
  material.stencilWrite = false
  material.needsUpdate = true
  return material
}

function ensureNormalBinMaterialState(material) {
  if (!material) {
    return
  }
  material.visible = true
  material.colorWrite = true
  material.depthWrite = true
  material.depthTest = true
  material.stencilWrite = false
}

function ensureStencilBlankMaterialState(material) {
  if (!material) {
    return
  }
  material.visible = true
  material.colorWrite = true
  material.depthWrite = true
  material.depthTest = true
  material.transparent = false
  material.stencilWrite = true
  material.stencilFail = THREE.KeepStencilOp
  material.stencilZFail = THREE.KeepStencilOp
  material.stencilZPass = THREE.KeepStencilOp
  if (isInstantCutoutBlankStencilTestActive()) {
    material.stencilRef = 1
    material.stencilFunc = THREE.NotEqualStencilFunc
  } else {
    material.stencilRef = INSTANT_CUTOUT_STENCIL_REF
    material.stencilFunc = THREE.EqualStencilFunc
  }
  material.needsUpdate = true
}

/**
 * Single stable editor bin mesh — geometry and material swap in place.
 */
function EditorBinMesh({
  enabledObjectCount = 0,
  blankGeometry = null,
  exactGeometry = null,
  exactResultFingerprint = null,
  currentCutoutFingerprint = null,
  exactResultIsCurrent = false,
  exactResultStale = false,
  isGenerating = false,
  isUpdatingBlank = false,
  useInstantCutoutMask = false,
  cutoutRequired = true,
}) {
  recordBinRender()

  const meshRef = useRef(null)
  const retainedGeometryRef = useRef(null)
  const retainedRenderSourceRef = useRef(null)

  const selectedRenderSource = useMemo(
    () =>
      coerceEditorBinRenderSource({
        enabledObjectCount,
        exactResultGeometry: exactGeometry,
        exactResultIsCurrent,
        exactResultFingerprint,
        currentCutoutFingerprint,
        exactResultStale,
        isGenerating,
        cutoutRequired,
      }),
    [
      enabledObjectCount,
      exactGeometry,
      exactResultIsCurrent,
      exactResultFingerprint,
      currentCutoutFingerprint,
      exactResultStale,
      isGenerating,
      cutoutRequired,
    ],
  )

  const activeBinGeometry = useMemo(
    () =>
      resolveActiveBinGeometry({
        selectedRenderSource,
        exactResultGeometry: exactGeometry,
        blankGeometry,
        retainedGeometry: retainedGeometryRef.current,
        retainedRenderSource: retainedRenderSourceRef.current,
      }),
    [selectedRenderSource, exactGeometry, blankGeometry],
  )

  const shouldShowEditorBin =
    activeBinGeometry != null && selectedRenderSource !== 'none'

  const useStencilBlank =
    useInstantCutoutMask && selectedRenderSource === 'multi-blank'

  const material = useMemo(() => {
    if (useStencilBlank) {
      return createInstantCutoutBinMaterial()
    }
    return createNormalBinMaterial()
  }, [selectedRenderSource, useInstantCutoutMask])

  const meshName = resolveMeshName(selectedRenderSource)

  useEffect(() => {
    recordBinMount()
  }, [])

  useLayoutEffect(() => {
    if (isUsableBinGeometry(activeBinGeometry)) {
      retainedGeometryRef.current = activeBinGeometry
      retainedRenderSourceRef.current = selectedRenderSource
    }
  }, [activeBinGeometry, selectedRenderSource])

  useLayoutEffect(() => {
    const mesh = meshRef.current
    if (!mesh) {
      return
    }

    const displayGeometry = isUsableBinGeometry(activeBinGeometry)
      ? activeBinGeometry
      : null

    mesh.name = meshName
    mesh.userData.binRenderSource = selectedRenderSource
    mesh.material = material

    if (useStencilBlank) {
      ensureStencilBlankMaterialState(
        Array.isArray(mesh.material) ? mesh.material[0] : mesh.material,
      )
    } else {
      ensureNormalBinMaterialState(
        Array.isArray(mesh.material) ? mesh.material[0] : mesh.material,
      )
    }

    mesh.visible = shouldShowEditorBin

    if (!displayGeometry) {
      if (mesh.geometry !== EMPTY_GEOMETRY) {
        mesh.geometry = EMPTY_GEOMETRY
      }
      return
    }

    if (mesh.geometry !== displayGeometry) {
      mesh.geometry = displayGeometry
      recordGeometrySwap()
    }
  }, [
    activeBinGeometry,
    shouldShowEditorBin,
    material,
    meshName,
    selectedRenderSource,
    useStencilBlank,
  ])

  useEffect(() => {
    if (!import.meta.env.DEV) {
      return
    }
    if (
      selectedRenderSource === 'single-exact' &&
      isInitialUploadTimelineActive()
    ) {
      notifyInitialUploadExactRendered(selectedRenderSource)
    }
  }, [selectedRenderSource])

  useEffect(() => {
    if (!import.meta.env.DEV || import.meta.env.VITE_GRIDFINITY_PERF_VERBOSE !== '1') {
      return
    }
    console.info('[editor-bin]', {
      selectedRenderSource,
      enabledObjectCount,
      useStencilBlank,
      blankMaterialUuid: material?.uuid ?? null,
      hasBlankGeometry: isUsableBinGeometry(blankGeometry),
      hasExactGeometry: isUsableBinGeometry(exactGeometry),
      hasRetainedGeometry: isUsableBinGeometry(retainedGeometryRef.current),
      activeBinGeometryUuid: activeBinGeometry?.uuid ?? null,
      shouldShowEditorBin,
      isUpdatingBlank,
    })
  }, [
    selectedRenderSource,
    enabledObjectCount,
    useStencilBlank,
    material,
    blankGeometry,
    exactGeometry,
    activeBinGeometry,
    shouldShowEditorBin,
    isUpdatingBlank,
  ])

  return (
    <group name="editor-bin-mesh" raycast={noopRaycast}>
      <mesh
        ref={meshRef}
        name={meshName}
        geometry={activeBinGeometry ?? EMPTY_GEOMETRY}
        material={material}
        visible={shouldShowEditorBin}
        userData={{ binRenderSource: selectedRenderSource }}
        raycast={noopRaycast}
        renderOrder={
          selectedRenderSource === 'single-exact' ||
          selectedRenderSource === 'single-retained-exact'
            ? INSTANT_CUTOUT_RENDER_ORDER.EXACT
            : INSTANT_CUTOUT_RENDER_ORDER.BLANK
        }
      />
    </group>
  )
}

export default memo(EditorBinMesh)

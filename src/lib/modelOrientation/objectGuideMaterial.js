import * as THREE from 'three'
import { INSTANT_CUTOUT_RENDER_ORDER } from '../booleanCutout/instantCutoutMaterials.js'

const GUIDE_COLOR = 0x4a90d9
const GUIDE_COLOR_MUTED = 0x6a8099
const WIREFRAME_COLOR = 0x6eb0f0
const WIREFRAME_COLOR_MUTED = 0x8aa0b8

/** Stable render order for transparent guide passes (after opaque bin/result). */
export const OBJECT_GUIDE_RENDER_ORDER = INSTANT_CUTOUT_RENDER_ORDER.GUIDE
export const OBJECT_GUIDE_WIREFRAME_RENDER_ORDER =
  INSTANT_CUTOUT_RENDER_ORDER.GUIDE_WIREFRAME

/** @type {Map<string, THREE.MeshStandardMaterial>} */
const guideMaterialCache = new Map()

/** @type {Map<string, THREE.LineBasicMaterial>} */
const wireframeMaterialCache = new Map()

function guideMaterialCacheKey({ selected = false, enabled = true } = {}) {
  return `${selected ? '1' : '0'}:${enabled ? '1' : '0'}`
}

export function createObjectGuideMaterial({
  selected = false,
  enabled = true,
} = {}) {
  return new THREE.MeshStandardMaterial({
    color: enabled ? GUIDE_COLOR : GUIDE_COLOR_MUTED,
    metalness: 0,
    roughness: enabled ? 0.85 : 0.9,
    transparent: true,
    opacity: enabled ? (selected ? 0.34 : 0.2) : 0.14,
    depthWrite: false,
    depthTest: true,
    side: THREE.FrontSide,
    blending: THREE.NormalBlending,
    polygonOffset: false,
  })
}

export function getObjectGuideMaterial({
  selected = false,
  enabled = true,
} = {}) {
  const key = guideMaterialCacheKey({ selected, enabled })
  let material = guideMaterialCache.get(key)
  if (!material) {
    material = createObjectGuideMaterial({ selected, enabled })
    guideMaterialCache.set(key, material)
  }
  return material
}

/** @deprecated Use getObjectGuideMaterial — mutating shared materials is unsafe. */
export function updateObjectGuideMaterial(material, { selected = false, enabled = true } = {}) {
  if (!material) {
    return
  }
  material.color.setHex(enabled ? GUIDE_COLOR : GUIDE_COLOR_MUTED)
  material.roughness = enabled ? 0.85 : 0.9
  material.opacity = enabled ? (selected ? 0.34 : 0.2) : 0.14
  material.side = THREE.FrontSide
  material.depthWrite = false
  material.depthTest = true
  material.needsUpdate = true
}

export function createObjectGuideWireframeMaterial({
  selected = false,
  enabled = true,
} = {}) {
  return new THREE.LineBasicMaterial({
    color: enabled ? WIREFRAME_COLOR : WIREFRAME_COLOR_MUTED,
    transparent: true,
    opacity: enabled
      ? selected
        ? 0.36
        : 0.24
      : 0.18,
    depthWrite: false,
    depthTest: true,
    blending: THREE.NormalBlending,
  })
}

export function getObjectGuideWireframeMaterial({
  selected = false,
  enabled = true,
} = {}) {
  const key = guideMaterialCacheKey({ selected, enabled })
  let material = wireframeMaterialCache.get(key)
  if (!material) {
    material = createObjectGuideWireframeMaterial({ selected, enabled })
    wireframeMaterialCache.set(key, material)
  }
  return material
}

/** @deprecated Use getObjectGuideWireframeMaterial */
export function updateObjectGuideWireframeMaterial(
  material,
  { selected = false, enabled = true } = {},
) {
  if (!material) {
    return
  }
  material.color.setHex(enabled ? WIREFRAME_COLOR : WIREFRAME_COLOR_MUTED)
  material.opacity = enabled ? (selected ? 0.36 : 0.24) : 0.18
  material.depthWrite = false
  material.depthTest = true
  material.needsUpdate = true
}

export function describeObjectGuideMaterial(material) {
  if (!material) {
    return null
  }
  return {
    transparent: material.transparent === true,
    opacity: material.opacity,
    side:
      material.side === THREE.FrontSide
        ? 'FrontSide'
        : material.side === THREE.BackSide
          ? 'BackSide'
          : material.side === THREE.DoubleSide
            ? 'DoubleSide'
            : material.side,
    depthTest: material.depthTest !== false,
    depthWrite: material.depthWrite === true,
    blending:
      material.blending === THREE.NormalBlending ? 'NormalBlending' : material.blending,
    polygonOffset: material.polygonOffset === true,
    renderOrder: OBJECT_GUIDE_RENDER_ORDER,
  }
}

export function createObjectGuideEdgesGeometry(sourceGeometry) {
  return new THREE.EdgesGeometry(sourceGeometry, 18)
}

import * as THREE from 'three'

const GUIDE_COLOR = 0x4a90d9
const WIREFRAME_COLOR = 0x6eb0f0

export function createObjectGuideMaterial({ selected = false } = {}) {
  return new THREE.MeshStandardMaterial({
    color: GUIDE_COLOR,
    metalness: 0,
    roughness: 0.85,
    transparent: true,
    opacity: selected ? 0.34 : 0.28,
    depthWrite: false,
    depthTest: true,
    side: THREE.FrontSide,
  })
}

export function createObjectGuideWireframeMaterial({ selected = false } = {}) {
  return new THREE.LineBasicMaterial({
    color: WIREFRAME_COLOR,
    transparent: true,
    opacity: selected ? 0.38 : 0.32,
    depthWrite: false,
    depthTest: true,
  })
}

export function createObjectGuideEdgesGeometry(sourceGeometry) {
  return new THREE.EdgesGeometry(sourceGeometry, 18)
}

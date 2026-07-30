const idByManifold = new WeakMap()
let nextManifoldId = 1

const LIFETIME_LOG_ENABLED = import.meta.env?.DEV ?? false

export function copyManifoldMeshToPlain(mesh) {
  return {
    numProp: mesh.numProp ?? 3,
    vertProperties: new Float32Array(mesh.vertProperties),
    triVerts: new Uint32Array(mesh.triVerts),
  }
}

export function trackManifoldCreated(label, manifold) {
  if (!manifold || !LIFETIME_LOG_ENABLED) {
    return manifold
  }

  const id = nextManifoldId
  nextManifoldId += 1
  idByManifold.set(manifold, { id, label })
  console.info(`[Manifold lifetime] created ${label} #${id}`)
  return manifold
}

export function deleteManifold(label, manifold) {
  if (!manifold?.delete) {
    return
  }

  if (LIFETIME_LOG_ENABLED) {
    const tracked = idByManifold.get(manifold)
    const id = tracked?.id ?? '?'
    const name = label ?? tracked?.label ?? 'manifold'
    console.info(`[Manifold lifetime] deleted ${name} #${id}`)
    idByManifold.delete(manifold)
  }

  manifold.delete()
}

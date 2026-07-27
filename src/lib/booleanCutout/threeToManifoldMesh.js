/**
 * Build a Manifold {@link Mesh} descriptor from plain triangle buffers.
 */
export function createManifoldMeshDescriptor({ numProp = 3, vertProperties, triVerts }) {
  if (!(vertProperties instanceof Float32Array)) {
    throw new Error('vertProperties must be a Float32Array.')
  }
  if (!(triVerts instanceof Uint32Array)) {
    throw new Error('triVerts must be a Uint32Array.')
  }
  if (vertProperties.length % numProp !== 0) {
    throw new Error('Vertex property buffer length does not match numProp.')
  }
  if (triVerts.length % 3 !== 0) {
    throw new Error('Triangle index buffer length is not divisible by 3.')
  }

  return {
    numProp,
    vertProperties,
    triVerts,
  }
}

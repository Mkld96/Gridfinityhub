export function prepareLoadedGeometry(geometry) {
  geometry.computeVertexNormals()
  geometry.computeBoundingBox()
  return geometry
}

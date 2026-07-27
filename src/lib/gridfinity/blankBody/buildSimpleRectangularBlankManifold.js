/**
 * Legacy reference solid: one axis-aligned box (establishes flicker-free baseline).
 */
export function buildSimpleRectangularBlankManifold(wasm, block) {
  const { Manifold } = wasm
  const { widthMm, depthMm, heightMm } = block
  return Manifold.cube([widthMm, heightMm, depthMm], true).translate(
    0,
    heightMm / 2,
    0,
  )
}

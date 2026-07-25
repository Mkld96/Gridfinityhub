/** Gridfinity vertical unit (mm). */
export const GRIDFINITY_U_MM = 7

export function defaultBinHeightMm(modelHeightMm, clearanceMm = 1) {
  const required = modelHeightMm + clearanceMm
  const uCount = Math.max(1, Math.ceil(required / GRIDFINITY_U_MM))
  return uCount * GRIDFINITY_U_MM
}

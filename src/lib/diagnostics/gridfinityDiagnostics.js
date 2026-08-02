/**
 * Opt-in lifecycle diagnostics for DEV and production preview builds.
 * Set VITE_GRIDFINITY_DIAGNOSTICS=1 at build time to enable outside DEV.
 */
export const diagnosticsEnabled =
  import.meta.env?.DEV ||
  import.meta.env?.VITE_GRIDFINITY_DIAGNOSTICS === '1'

/**
 * Gridfinity underside tuning UI and dev-only cutout overrides.
 *
 * Normal development (`npm run dev`):
 *   clean user-facing UI, production underside defaults.
 *
 * Enable dev tools (Command Prompt):
 *   set VITE_GRIDFINITY_DEV_TOOLS=1
 *   npm run dev
 *
 * Return to normal UI:
 *   set VITE_GRIDFINITY_DEV_TOOLS=
 *   npm run dev
 */
export function isGridfinityDevToolsEnabled() {
  return (
    import.meta.env.DEV === true &&
    import.meta.env.VITE_GRIDFINITY_DEV_TOOLS === '1'
  )
}

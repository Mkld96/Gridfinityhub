/** Layout breakpoints (px). Keep in sync with CSS media queries. */
export const LAYOUT_BREAKPOINTS = {
  /** Left sidebar becomes an overlay drawer; right sidebar hidden. */
  DRAWER: 1024,
  /** Right information sidebar hidden to preserve workspace width. */
  HIDE_RIGHT_SIDEBAR: 1280,
  /** Reduced spacing, smaller top bar, compact controls. */
  COMPACT: 1200,
}

/**
 * @typedef {'wide' | 'desktop' | 'drawer'} LayoutMode
 */

/**
 * @param {number} width
 * @returns {LayoutMode}
 */
export function getLayoutModeFromWidth(width) {
  if (width <= LAYOUT_BREAKPOINTS.DRAWER) {
    return 'drawer'
  }
  if (width <= LAYOUT_BREAKPOINTS.HIDE_RIGHT_SIDEBAR) {
    return 'desktop'
  }
  return 'wide'
}

/**
 * @param {number} width
 */
export function isDrawerLayout(width) {
  return width <= LAYOUT_BREAKPOINTS.DRAWER
}

/**
 * @param {number} width
 */
export function isCompactLayout(width) {
  return width <= LAYOUT_BREAKPOINTS.COMPACT
}

/**
 * @param {number} width
 */
export function shouldShowRightSidebar(width) {
  return width > LAYOUT_BREAKPOINTS.HIDE_RIGHT_SIDEBAR
}

/**
 * @param {number} width
 */
export function shouldDefaultSidebarOpen(width) {
  return !isDrawerLayout(width)
}

/**
 * CSS class names applied to the app shell for layout state.
 * @param {{ layoutMode: LayoutMode, leftSidebarOpen: boolean, viewportWidth: number }} params
 */
export function getAppShellLayoutClasses({
  layoutMode,
  leftSidebarOpen,
  viewportWidth,
}) {
  const classes = [`app-shell--${layoutMode}`]
  if (leftSidebarOpen) {
    classes.push('app-shell--sidebar-open')
  } else {
    classes.push('app-shell--sidebar-closed')
  }
  if (isCompactLayout(viewportWidth)) {
    classes.push('app-shell--compact')
  }
  if (!shouldShowRightSidebar(viewportWidth)) {
    classes.push('app-shell--no-right-sidebar')
  }
  return classes
}

import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  getAppShellLayoutClasses,
  getLayoutModeFromWidth,
  isDrawerLayout,
  shouldDefaultSidebarOpen,
} from '../lib/layout/responsiveLayout.js'

function readViewportWidth() {
  if (typeof window === 'undefined') {
    return 1920
  }
  return window.innerWidth
}

export function useResponsiveShell() {
  const [viewportWidth, setViewportWidth] = useState(readViewportWidth)
  const [leftSidebarOpen, setLeftSidebarOpen] = useState(() =>
    shouldDefaultSidebarOpen(readViewportWidth()),
  )

  useEffect(() => {
    let previousWidth = readViewportWidth()

    function handleResize() {
      const width = readViewportWidth()
      setViewportWidth(width)

      if (!isDrawerLayout(previousWidth) && isDrawerLayout(width)) {
        setLeftSidebarOpen(false)
      } else if (isDrawerLayout(previousWidth) && !isDrawerLayout(width)) {
        setLeftSidebarOpen(true)
      }

      previousWidth = width
    }

    window.addEventListener('resize', handleResize)
    return () => window.removeEventListener('resize', handleResize)
  }, [])

  const layoutMode = useMemo(
    () => getLayoutModeFromWidth(viewportWidth),
    [viewportWidth],
  )

  const appShellLayoutClasses = useMemo(
    () =>
      getAppShellLayoutClasses({
        layoutMode,
        leftSidebarOpen,
        viewportWidth,
      }),
    [layoutMode, leftSidebarOpen, viewportWidth],
  )

  const toggleLeftSidebar = useCallback(() => {
    setLeftSidebarOpen((open) => !open)
  }, [])

  const closeLeftSidebar = useCallback(() => {
    setLeftSidebarOpen(false)
  }, [])

  return {
    viewportWidth,
    layoutMode,
    leftSidebarOpen,
    setLeftSidebarOpen,
    toggleLeftSidebar,
    closeLeftSidebar,
    appShellLayoutClasses,
    isDrawerLayout: layoutMode === 'drawer',
  }
}

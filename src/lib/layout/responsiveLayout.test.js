import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  getAppShellLayoutClasses,
  getLayoutModeFromWidth,
  isCompactLayout,
  isDrawerLayout,
  shouldDefaultSidebarOpen,
  shouldShowRightSidebar,
} from './responsiveLayout.js'

describe('responsiveLayout', () => {
  it('classifies viewport widths into layout modes', () => {
    assert.equal(getLayoutModeFromWidth(1920), 'wide')
    assert.equal(getLayoutModeFromWidth(1440), 'wide')
    assert.equal(getLayoutModeFromWidth(1280), 'desktop')
    assert.equal(getLayoutModeFromWidth(1024), 'drawer')
    assert.equal(getLayoutModeFromWidth(768), 'drawer')
  })

  it('defaults sidebar open only above drawer breakpoint', () => {
    assert.equal(shouldDefaultSidebarOpen(1280), true)
    assert.equal(shouldDefaultSidebarOpen(1024), false)
    assert.equal(shouldDefaultSidebarOpen(900), false)
  })

  it('hides right sidebar at and below 1280px', () => {
    assert.equal(shouldShowRightSidebar(1281), true)
    assert.equal(shouldShowRightSidebar(1280), false)
    assert.equal(shouldShowRightSidebar(1024), false)
  })

  it('detects compact spacing breakpoint', () => {
    assert.equal(isCompactLayout(1200), true)
    assert.equal(isCompactLayout(1201), false)
    assert.equal(isDrawerLayout(1024), true)
    assert.equal(isDrawerLayout(1025), false)
  })

  it('builds app shell class names from layout state', () => {
    assert.deepEqual(
      getAppShellLayoutClasses({
        layoutMode: 'wide',
        leftSidebarOpen: true,
        viewportWidth: 1920,
      }),
      ['app-shell--wide', 'app-shell--sidebar-open'],
    )

    assert.deepEqual(
      getAppShellLayoutClasses({
        layoutMode: 'drawer',
        leftSidebarOpen: false,
        viewportWidth: 900,
      }),
      [
        'app-shell--drawer',
        'app-shell--sidebar-closed',
        'app-shell--compact',
        'app-shell--no-right-sidebar',
      ],
    )
  })
})

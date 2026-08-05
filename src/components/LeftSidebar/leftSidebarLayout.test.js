import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, it } from 'node:test'

const sidebarSharedSource = readFileSync(
  join(dirname(fileURLToPath(import.meta.url)), '../sidebar-shared.css'),
  'utf8',
)
const gridfinitySettingsCss = readFileSync(
  join(dirname(fileURLToPath(import.meta.url)), 'GridfinitySettings.css'),
  'utf8',
)
const gridfinitySettingsSource = readFileSync(
  join(dirname(fileURLToPath(import.meta.url)), 'GridfinitySettings.jsx'),
  'utf8',
)
const leftSidebarSource = readFileSync(
  join(dirname(fileURLToPath(import.meta.url)), 'LeftSidebar.jsx'),
  'utf8',
)
const sliderNumberFieldCss = readFileSync(
  join(dirname(fileURLToPath(import.meta.url)), '../shared/SliderNumberField.css'),
  'utf8',
)

describe('leftSidebarLayout', () => {
  it('allows horizontal scroll on the sidebar container with dark scrollbar fallback', () => {
    assert.ok(sidebarSharedSource.includes('.sidebar__content'))
    assert.ok(sidebarSharedSource.includes('overflow-x: auto'))
    assert.ok(sidebarSharedSource.includes('overflow-y: auto'))
  })

  it('themes sidebar scrollbars with panel colors', () => {
    assert.ok(sidebarSharedSource.includes('scrollbar-color'))
    assert.ok(sidebarSharedSource.includes('::-webkit-scrollbar-thumb'))
  })

  it('defines a sidebar container query context on the left panel', () => {
    assert.ok(sidebarSharedSource.includes('container-type: inline-size'))
    assert.ok(sidebarSharedSource.includes('container-name: sidebar'))
  })

  it('does not expand manual grid controls beyond the sidebar width', () => {
    assert.ok(!gridfinitySettingsCss.includes('margin-left: -8px'))
    assert.ok(!gridfinitySettingsCss.includes('margin-right: -8px'))
    assert.ok(gridfinitySettingsCss.includes('max-width: 100%'))
  })

  it('uses a three-column slider row that protects numeric input and unit labels', () => {
    assert.ok(
      sliderNumberFieldCss.includes(
        'grid-template-columns: minmax(0, 1fr) minmax(3.5rem, auto) max-content',
      ),
    )
    assert.ok(sliderNumberFieldCss.includes('.slider-number-field__number-wrap'))
    assert.ok(sliderNumberFieldCss.includes('display: contents'))
    assert.ok(sliderNumberFieldCss.includes('min-width: max-content'))
    assert.ok(sliderNumberFieldCss.includes('@container sidebar'))
  })

  it('styles the panel title larger than section headings with compact spacing below', () => {
    assert.ok(sidebarSharedSource.includes('font-size: var(--sidebar-panel-title-size)'))
    assert.ok(
      sidebarSharedSource.includes('font-weight: var(--sidebar-panel-title-weight)'),
    )
    assert.ok(sidebarSharedSource.includes('font-family: var(--font-sans)'))
    assert.ok(sidebarSharedSource.includes('letter-spacing: 0'))
    assert.ok(
      sidebarSharedSource.includes('font-size: var(--sidebar-section-title-size)'),
    )
    assert.ok(
      sidebarSharedSource.includes('line-height: var(--sidebar-section-title-line-height)'),
    )
    assert.ok(
      sidebarSharedSource.includes('font-weight: var(--sidebar-section-title-weight)'),
    )
    assert.ok(
      sidebarSharedSource.includes(
        'padding: clamp(5px, 0.75vw, 7px) var(--sidebar-content-inset-x)',
      ),
    )
    assert.ok(
      sidebarSharedSource.includes('clamp(3px, 0.45vw, 5px)') &&
        sidebarSharedSource.includes('.sidebar__header'),
    )
  })

  it('uses a single Grid size section title without a duplicate group label', () => {
    assert.ok(leftSidebarSource.includes('sidebar__section-title">Grid size</h3>'))
    assert.ok(!leftSidebarSource.includes('sidebar__section-title">Gridfinity</h3>'))
    assert.ok(!gridfinitySettingsSource.includes('gridfinity-settings__group-label">Grid size'))
  })

  it('aligns panel and subsection headings on the same horizontal inset', () => {
    assert.ok(sidebarSharedSource.includes('var(--sidebar-content-inset-x)'))
    assert.ok(!sidebarSharedSource.includes('calc(var(--sidebar-content-padding) + 2px)'))
    assert.match(
      sidebarSharedSource,
      /\.sidebar__header[\s\S]*?padding:[\s\S]*?var\(--sidebar-content-inset-x\)/,
    )
    assert.match(
      sidebarSharedSource,
      /\.sidebar__content[\s\S]*?padding:[\s\S]*?var\(--sidebar-content-inset-x\)/,
    )
  })
})

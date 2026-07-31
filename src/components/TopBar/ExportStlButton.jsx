import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from 'react'
import { createPortal } from 'react-dom'
import ExportDetailsPopover from './ExportDetailsPopover.jsx'
import './ExportStlButton.css'

const VIEWPORT_MARGIN_PX = 8
const POPOVER_GAP_PX = 6

function ChevronDownIcon() {
  return (
    <svg
      className="export-stl__chevron"
      width="12"
      height="12"
      viewBox="0 0 12 12"
      aria-hidden="true"
    >
      <path
        d="M2.5 4.5 6 8l3.5-3.5"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

function computePopoverStyle(anchorElement, popoverElement) {
  if (!anchorElement || !popoverElement) {
    return null
  }

  const anchorRect = anchorElement.getBoundingClientRect()
  const popoverRect = popoverElement.getBoundingClientRect()
  const viewportWidth = window.innerWidth
  const viewportHeight = window.innerHeight

  const spaceBelow =
    viewportHeight - anchorRect.bottom - VIEWPORT_MARGIN_PX
  const spaceAbove = anchorRect.top - VIEWPORT_MARGIN_PX
  const placeAbove =
    popoverRect.height + POPOVER_GAP_PX > spaceBelow &&
    spaceAbove > spaceBelow

  let top = placeAbove
    ? anchorRect.top - popoverRect.height - POPOVER_GAP_PX
    : anchorRect.bottom + POPOVER_GAP_PX

  let left = anchorRect.right - popoverRect.width
  left = Math.max(
    VIEWPORT_MARGIN_PX,
    Math.min(left, viewportWidth - popoverRect.width - VIEWPORT_MARGIN_PX),
  )

  top = Math.max(
    VIEWPORT_MARGIN_PX,
    Math.min(top, viewportHeight - popoverRect.height - VIEWPORT_MARGIN_PX),
  )

  return {
    top: `${top}px`,
    left: `${left}px`,
  }
}

export default function ExportStlButton({
  disabled,
  loading,
  label,
  onClick,
  exportSummary,
}) {
  const popoverId = useId()
  const splitRef = useRef(null)
  const menuTriggerRef = useRef(null)
  const popoverRef = useRef(null)
  const [open, setOpen] = useState(false)
  const [popoverStyle, setPopoverStyle] = useState(null)

  const closePopover = useCallback(() => {
    setOpen(false)
  }, [])

  const updatePopoverPosition = useCallback(() => {
    const style = computePopoverStyle(splitRef.current, popoverRef.current)
    if (style) {
      setPopoverStyle(style)
    }
  }, [])

  useLayoutEffect(() => {
    if (!open) {
      return
    }
    updatePopoverPosition()
  }, [open, exportSummary, updatePopoverPosition])

  useEffect(() => {
    if (!open) {
      return undefined
    }

    function handlePointerDown(event) {
      const target = event.target
      if (
        splitRef.current?.contains(target) ||
        popoverRef.current?.contains(target)
      ) {
        return
      }
      closePopover()
    }

    function handleKeyDown(event) {
      if (event.key !== 'Escape') {
        return
      }
      event.preventDefault()
      closePopover()
      menuTriggerRef.current?.focus()
    }

    function handleResize() {
      closePopover()
    }

    document.addEventListener('pointerdown', handlePointerDown)
    document.addEventListener('keydown', handleKeyDown)
    window.addEventListener('resize', handleResize)

    return () => {
      document.removeEventListener('pointerdown', handlePointerDown)
      document.removeEventListener('keydown', handleKeyDown)
      window.removeEventListener('resize', handleResize)
    }
  }, [closePopover, open])

  function handleMenuToggle() {
    setOpen((current) => !current)
  }

  return (
    <div className="export-stl">
      <div className="export-stl__split" ref={splitRef}>
        <button
          type="button"
          className="export-stl__button"
          disabled={disabled}
          onClick={onClick}
          aria-busy={loading || undefined}
        >
          {label}
        </button>
        <button
          ref={menuTriggerRef}
          type="button"
          className="export-stl__menu-trigger"
          disabled={!exportSummary}
          onClick={handleMenuToggle}
          aria-label="Show export details"
          aria-expanded={open}
          aria-controls={popoverId}
        >
          <ChevronDownIcon />
        </button>
      </div>

      {open
        ? createPortal(
            <div
              ref={popoverRef}
              id={popoverId}
              className={`export-stl__popover${popoverStyle ? ' export-stl__popover--positioned' : ''}`}
              style={popoverStyle ?? undefined}
              role="dialog"
              aria-label="Export details"
            >
              <ExportDetailsPopover summary={exportSummary} />
            </div>,
            document.body,
          )
        : null}
    </div>
  )
}

import '../LeftSidebar/GridfinitySettings.css'
import '../LeftSidebar/SidebarAction.css'
import './CutoutUpdateControls.css'
import { resolveCutoutUpdateHelperText } from './cutoutUpdateControlsText.js'

export default function CutoutUpdateControls({
  disabled = false,
  hasModel = false,
  autoCutoutUpdate = true,
  onAutoCutoutUpdateChange,
  ignoreInternalCavities = false,
  onIgnoreInternalCavitiesChange,
  cutoutNeedsUpdate = false,
  cutoutRequired = true,
  cutoutGenerating = false,
  onUpdateCutout,
}) {
  const updateDisabled =
    disabled ||
    autoCutoutUpdate ||
    !hasModel ||
    cutoutGenerating ||
    !cutoutNeedsUpdate ||
    !cutoutRequired

  const helperText = resolveCutoutUpdateHelperText({
    autoCutoutUpdate,
    hasModel,
    cutoutGenerating,
    cutoutRequired,
  })

  return (
    <div className="cutout-update-controls">
      <label className="gridfinity-settings__toggle-field cutout-update-controls__toggle">
        <input
          type="checkbox"
          checked={autoCutoutUpdate}
          disabled={disabled}
          onChange={(event) => onAutoCutoutUpdateChange?.(event.target.checked)}
        />
        <span>Auto update</span>
      </label>
      <label className="gridfinity-settings__toggle-field cutout-update-controls__toggle">
        <input
          type="checkbox"
          checked={ignoreInternalCavities}
          disabled={disabled}
          onChange={(event) =>
            onIgnoreInternalCavitiesChange?.(event.target.checked)
          }
        />
        <span>Ignore internal cavities</span>
      </label>
      <p className="gridfinity-settings__helper-text cutout-update-controls__helper">
        Uses the model&apos;s outer shape for the cutout.
      </p>
      <button
        type="button"
        className="sidebar-action sidebar-action--emphasis cutout-update-controls__button"
        disabled={updateDisabled}
        onClick={onUpdateCutout}
      >
        Update cutout
      </button>
      <div
        className="cutout-update-controls__status"
        aria-live="polite"
        aria-atomic="true"
      >
        {cutoutGenerating ? (
          <span
            className="cutout-update-controls__spinner"
            aria-hidden="true"
          />
        ) : null}
        <p className="gridfinity-settings__helper-text cutout-update-controls__helper">
          {helperText}
        </p>
      </div>
    </div>
  )
}


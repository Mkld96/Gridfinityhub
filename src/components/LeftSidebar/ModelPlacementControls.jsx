import './ModelPlacementControls.css'
import './SidebarAction.css'

export default function ModelPlacementControls({
  disabled,
  onRotate90X,
  onRotate90Y,
  onRotate90Z,
  onCenterModel,
  onResetPlacement,
  centerModelDisabled = true,
}) {
  return (
    <div className="model-placement">
      <div className="model-placement__button-row">
        <button
          type="button"
          className="sidebar-action sidebar-action--compact"
          disabled={disabled}
          onClick={onRotate90X}
        >
          X 90°
        </button>
        <button
          type="button"
          className="sidebar-action sidebar-action--compact"
          disabled={disabled}
          onClick={onRotate90Y}
        >
          Y 90°
        </button>
        <button
          type="button"
          className="sidebar-action sidebar-action--compact"
          disabled={disabled}
          onClick={onRotate90Z}
        >
          Z 90°
        </button>
      </div>
      <button
        type="button"
        className="sidebar-action sidebar-action--emphasis"
        disabled={centerModelDisabled}
        onClick={onCenterModel}
      >
        Center Model
      </button>
      <button
        type="button"
        className="sidebar-action sidebar-action--subtle"
        disabled={disabled}
        onClick={onResetPlacement}
      >
        Reset Placement
      </button>
    </div>
  )
}

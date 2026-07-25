import './SidebarAction.css'

export default function ResetRotationButton({ disabled, onClick }) {
  return (
    <button
      type="button"
      className="sidebar-action"
      disabled={disabled}
      onClick={onClick}
    >
      Reset rotation
    </button>
  )
}

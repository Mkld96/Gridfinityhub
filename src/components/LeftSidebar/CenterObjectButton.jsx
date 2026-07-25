import './SidebarAction.css'

export default function CenterObjectButton({ disabled, onClick }) {
  return (
    <button
      type="button"
      className="sidebar-action"
      disabled={disabled}
      onClick={onClick}
    >
      Center object
    </button>
  )
}

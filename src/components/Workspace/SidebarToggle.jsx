import './SidebarToggle.css'

export default function SidebarToggle({ isOpen, onToggle, className = '' }) {
  return (
    <button
      type="button"
      className={`workspace-sidebar-toggle ${className}`.trim()}
      onClick={onToggle}
      aria-expanded={isOpen}
      aria-controls="left-sidebar"
      title={isOpen ? 'Hide tools panel' : 'Show tools panel'}
    >
      <span className="workspace-sidebar-toggle__icon" aria-hidden="true">
        {isOpen ? '◀' : '▶'}
      </span>
      <span className="workspace-sidebar-toggle__label">Tools</span>
    </button>
  )
}

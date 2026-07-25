import './PlaceholderAction.css'

export default function PlaceholderAction({
  children,
  variant = 'default',
  className = '',
}) {
  return (
    <button
      type="button"
      className={`placeholder-action placeholder-action--${variant} ${className}`.trim()}
      disabled
      title="Coming soon"
      aria-disabled="true"
    >
      <span>{children}</span>
      <span className="placeholder-action__badge">Soon</span>
    </button>
  )
}

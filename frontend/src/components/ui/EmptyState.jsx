// Friendly "nothing here" box: icon + title + text + optional action button.
export default function EmptyState({ icon: Icon, title, text, action, className = '' }) {
  return (
    <div className={`card empty-state ${className}`}>
      {Icon && (
        <span className="empty-icon">
          <Icon size={28} aria-hidden="true" />
        </span>
      )}
      <h3>{title}</h3>
      {text && <p className="muted">{text}</p>}
      {action && <div className="empty-action">{action}</div>}
    </div>
  );
}

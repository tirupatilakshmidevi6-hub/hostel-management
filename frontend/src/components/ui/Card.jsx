// White card. With onClick it becomes clickable (hover lift, keyboard Enter / Space).
export default function Card({ onClick, className = '', children, ...props }) {
  if (!onClick) {
    return (
      <div className={`card ${className}`} {...props}>
        {children}
      </div>
    );
  }

  function handleKey(e) {
    if (e.target !== e.currentTarget) return;
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      onClick(e);
    }
  }

  return (
    <div
      className={`card card-clickable ${className}`}
      role="link"
      tabIndex={0}
      onClick={onClick}
      onKeyDown={handleKey}
      {...props}
    >
      {children}
    </div>
  );
}

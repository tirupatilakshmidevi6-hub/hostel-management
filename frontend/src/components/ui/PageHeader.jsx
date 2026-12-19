// Page title row: title (+ optional count / subtitle) on the left, actions on the right.
// Wraps on small screens so buttons are never cut off.
export default function PageHeader({ title, count, subtitle, actions, back }) {
  return (
    <div className="page-header">
      <div className="page-title">
        {back}
        <h1>
          {title}
          {count !== undefined && <span className="title-count">{count}</span>}
        </h1>
        {subtitle && <p className="muted">{subtitle}</p>}
      </div>
      {actions && <div className="page-actions">{actions}</div>}
    </div>
  );
}

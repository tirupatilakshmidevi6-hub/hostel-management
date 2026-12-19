// Number tile with an icon. tone = primary | success | warning | danger | neutral
export default function StatCard({ icon: Icon, label, value, tone = 'primary', hint }) {
  return (
    <div className="card stat-card">
      {Icon && (
        <span className={`stat-icon tone-${tone}`}>
          <Icon size={20} aria-hidden="true" />
        </span>
      )}
      <div className="stat-text">
        <div className="stat-label">{label}</div>
        <div className="stat-value">{value}</div>
        {hint && <div className="stat-hint">{hint}</div>}
      </div>
    </div>
  );
}

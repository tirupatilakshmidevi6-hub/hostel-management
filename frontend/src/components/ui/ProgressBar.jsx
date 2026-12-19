// Thin progress bar. value = 0-100. tone = primary | success | warning | danger
export default function ProgressBar({ value, tone = 'primary', label }) {
  const width = Math.max(0, Math.min(100, value));
  return (
    <div
      className="progress"
      role="progressbar"
      aria-valuenow={Math.round(width)}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-label={label}
    >
      <span className={`progress-fill tone-fill-${tone}`} style={{ width: `${width}%` }} />
    </div>
  );
}

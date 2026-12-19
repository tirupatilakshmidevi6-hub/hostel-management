// Row of filter chips. options = [{ value, label, count }]
import { useTranslation } from 'react-i18next';

export default function FilterChips({ options, value, onChange, label }) {
  const { t } = useTranslation();
  return (
    <div className="chips" role="group" aria-label={label || t('common.filter')}>
      {options.map((opt) => (
        <button
          key={opt.value}
          type="button"
          className={`chip ${value === opt.value ? 'active' : ''}`}
          aria-pressed={value === opt.value}
          onClick={() => onChange(opt.value)}
        >
          {opt.label}
          {opt.count !== undefined && <span className="chip-count">{opt.count}</span>}
        </button>
      ))}
    </div>
  );
}

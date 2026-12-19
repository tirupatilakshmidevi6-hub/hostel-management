// Month picker: ◀ December 2026 ▶. Click the month name to pick any month.
// value / onChange use 'YYYY-MM'. The month name follows the app language.
import { useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { addMonths, formatMonth } from '../../utils/format';

export default function MonthPicker({ value, onChange }) {
  const { t } = useTranslation();
  const inputRef = useRef(null);
  const label = formatMonth(value);

  function openPicker() {
    const input = inputRef.current;
    if (input && typeof input.showPicker === 'function') {
      try {
        input.showPicker();
        return;
      } catch {
        // Some browsers block showPicker; fall back to focusing the input
      }
    }
    input?.focus();
  }

  return (
    <div className="month-picker">
      <button
        type="button"
        className="month-arrow"
        onClick={() => onChange(addMonths(value, -1))}
        aria-label={t('common.month.previous')}
      >
        <ChevronLeft size={20} />
      </button>
      <button
        type="button"
        className="month-label"
        onClick={openPicker}
        aria-label={t('common.month.change', { month: label })}
      >
        {label}
      </button>
      <input
        ref={inputRef}
        className="month-native"
        type="month"
        value={value}
        onChange={(e) => e.target.value && onChange(e.target.value)}
        tabIndex={-1}
        aria-hidden="true"
      />
      <button
        type="button"
        className="month-arrow"
        onClick={() => onChange(addMonths(value, 1))}
        aria-label={t('common.month.next')}
      >
        <ChevronRight size={20} />
      </button>
    </div>
  );
}

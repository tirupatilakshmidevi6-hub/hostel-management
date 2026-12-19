// Search box with a search icon.
import { useTranslation } from 'react-i18next';
import { Search } from 'lucide-react';

export default function SearchInput({ value, onChange, placeholder, className = '' }) {
  const { t } = useTranslation();
  const text = placeholder || t('common.search');
  return (
    <div className={`search-input ${className}`}>
      <Search size={18} aria-hidden="true" />
      <input
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={text}
        aria-label={text}
      />
    </div>
  );
}

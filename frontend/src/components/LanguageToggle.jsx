// "English | తెలుగు" switch. Used on the auth pages (top right), in the sidebar and in the mobile menu.
// tone = light (on white: login pages and the sidebar) | dark (on a dark background)
import { useTranslation } from 'react-i18next';
import { Languages } from 'lucide-react';
import { LANGUAGES } from '../i18n';
import { useAuth } from '../context/AuthContext.jsx';

export default function LanguageToggle({ tone = 'light', className = '' }) {
  const { t, i18n } = useTranslation();
  const { changeLanguage } = useAuth();

  return (
    <div className={`lang-toggle lang-toggle-${tone} ${className}`} role="group" aria-label={t('common.language')}>
      <Languages size={16} aria-hidden="true" className="lang-toggle-icon" />
      {LANGUAGES.map(({ code, label }) => {
        const active = i18n.language === code;
        return (
          <button
            key={code}
            type="button"
            lang={code}
            className={active ? 'active' : ''}
            aria-pressed={active}
            onClick={() => changeLanguage(code)}
          >
            {label}
          </button>
        );
      })}
    </div>
  );
}

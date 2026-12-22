// "Light | Dark" switch in the side menu (tablet / desktop). On phones: Profile → Theme.
// Same look as the language switch above it.
import { useTranslation } from 'react-i18next';
import { Moon, Sun } from 'lucide-react';
import { THEMES, useTheme } from '../context/ThemeContext.jsx';

const ICONS = { light: Sun, dark: Moon };

export default function ThemeToggle({ className = '' }) {
  const { t } = useTranslation();
  const { theme, setTheme } = useTheme();

  return (
    <div className={`lang-toggle lang-toggle-light theme-toggle ${className}`} role="group" aria-label={t('theme.title')}>
      {THEMES.map((code) => {
        const Icon = ICONS[code];
        const active = theme === code;
        return (
          <button key={code} type="button" className={active ? 'active' : ''} aria-pressed={active} onClick={() => setTheme(code)}>
            <Icon size={14} aria-hidden="true" />
            {t(`theme.${code}`)}
          </button>
        );
      })}
    </div>
  );
}

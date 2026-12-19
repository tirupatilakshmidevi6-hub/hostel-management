// Layout for login, sign up and status pages.
// Desktop: indigo panel on the left (app name, tagline, building icon) + form card on the right.
// Mobile: only the form card. The language switch sits at the top right on every size.
import { useTranslation } from 'react-i18next';
import { Building2, CircleCheck } from 'lucide-react';
import LanguageToggle from './LanguageToggle.jsx';

export default function AuthLayout({ title, subtitle, icon: Icon, children }) {
  const { t } = useTranslation();
  return (
    <div className="auth-page">
      <aside className="auth-panel" aria-hidden="true">
        <div className="auth-panel-inner">
          <div className="brand brand-light">
            <span className="brand-mark">
              <Building2 size={22} />
            </span>
            {t('common.appName')}
          </div>
          <div className="auth-hero">
            <span className="auth-hero-icon">
              <Building2 size={56} strokeWidth={1.5} />
            </span>
            <h2>{t('auth.hero.title')}</h2>
            <p>{t('auth.hero.text')}</p>
            <ul className="auth-points">
              <li>
                <CircleCheck size={18} /> {t('auth.hero.point1')}
              </li>
              <li>
                <CircleCheck size={18} /> {t('auth.hero.point2')}
              </li>
              <li>
                <CircleCheck size={18} /> {t('auth.hero.point3')}
              </li>
            </ul>
          </div>
        </div>
      </aside>

      <main className="auth-main">
        <LanguageToggle className="auth-lang" />
        <div className="auth-card">
          <div className="brand auth-card-brand">
            <span className="brand-mark">
              <Building2 size={20} />
            </span>
            {t('common.appName')}
          </div>
          {Icon && (
            <span className="auth-status-icon">
              <Icon size={28} />
            </span>
          )}
          {title && <h1 className="auth-title">{title}</h1>}
          {subtitle && <p className="auth-subtitle">{subtitle}</p>}
          {children}
        </div>
      </main>
    </div>
  );
}

// Small "Install the app" banner on the dashboard. Shown until dismissed (remembered).
// iPhone: shows the "Share -> Add to Home Screen" tip instead of a button.
import { useTranslation } from 'react-i18next';
import { Download, Smartphone, X } from 'lucide-react';
import { useInstall } from '../context/InstallContext.jsx';
import Button from './ui/Button.jsx';

export default function InstallBanner() {
  const { t } = useTranslation();
  const { available, canInstall, bannerDismissed, install, dismissBanner } = useInstall();
  if (!available || bannerDismissed) return null;

  return (
    <div className="install-banner" role="region" aria-label={t('pwa.install.title')}>
      <span className="install-icon">
        <Smartphone size={20} aria-hidden="true" />
      </span>
      <div className="install-text">
        <strong>{t('pwa.install.title')}</strong>
        <span>{canInstall ? t('pwa.install.text') : t('pwa.install.iosTip')}</span>
      </div>
      {canInstall && (
        <Button size="sm" icon={Download} onClick={install}>
          {t('pwa.install.button')}
        </Button>
      )}
      <button type="button" className="install-close" onClick={dismissBanner} aria-label={t('common.dismiss')}>
        <X size={16} />
      </button>
    </div>
  );
}

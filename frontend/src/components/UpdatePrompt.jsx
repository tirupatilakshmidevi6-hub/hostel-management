// Registers the service worker and shows "New version available" + Update when a new
// version of the app has been deployed.
import { useTranslation } from 'react-i18next';
import { useRegisterSW } from 'virtual:pwa-register/react';
import { RefreshCw, X } from 'lucide-react';

export default function UpdatePrompt() {
  const { t } = useTranslation();
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisterError() {
      // No service worker (e.g. "npm run dev"): the app works normally without it
    },
  });

  if (!needRefresh) return null;

  return (
    <div className="update-toast" role="status">
      <RefreshCw size={20} aria-hidden="true" />
      <span>{t('pwa.update.text')}</span>
      <button type="button" className="btn btn-primary btn-sm" onClick={() => updateServiceWorker(true)}>
        <span>{t('pwa.update.button')}</span>
      </button>
      <button
        type="button"
        className="update-close"
        onClick={() => setNeedRefresh(false)}
        aria-label={t('common.dismiss')}
      >
        <X size={16} />
      </button>
    </div>
  );
}

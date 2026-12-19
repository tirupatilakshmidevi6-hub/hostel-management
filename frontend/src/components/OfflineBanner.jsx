// "You are offline" bar at the top of every screen, with Try again.
// Saved screens still open offline (service worker); data needs the internet.
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { RefreshCw, WifiOff } from 'lucide-react';

export default function OfflineBanner() {
  const { t } = useTranslation();
  const [online, setOnline] = useState(() => navigator.onLine);
  const [stillOffline, setStillOffline] = useState(false);

  useEffect(() => {
    const goOnline = () => {
      setOnline(true);
      setStillOffline(false);
    };
    const goOffline = () => setOnline(false);
    window.addEventListener('online', goOnline);
    window.addEventListener('offline', goOffline);
    return () => {
      window.removeEventListener('online', goOnline);
      window.removeEventListener('offline', goOffline);
    };
  }, []);

  if (online) return null;

  function retry() {
    if (navigator.onLine) {
      window.location.reload();
      return;
    }
    setStillOffline(true);
  }

  return (
    <div className="offline-banner" role="alert">
      <WifiOff size={20} aria-hidden="true" />
      <div className="offline-text">
        <strong>{t('pwa.offline.title')}</strong>
        <span>{stillOffline ? t('pwa.offline.still') : t('pwa.offline.text')}</span>
      </div>
      <button type="button" className="offline-retry" onClick={retry}>
        <RefreshCw size={16} aria-hidden="true" />
        {t('common.tryAgain')}
      </button>
    </div>
  );
}

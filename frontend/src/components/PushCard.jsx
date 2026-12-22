// Small card on the owner's dashboard: "Get rent reminders on your phone" + Turn on.
// Shown once: hidden after it is turned on or dismissed (remembered on this device),
// and never shown when notifications were already allowed or blocked in the browser.
// The permission question is asked only when the user taps "Turn on".
// iPhone in the browser: explains that push works only after "Add to Home Screen" (iOS 16.4+).
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { BellRing, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import Button from './ui/Button.jsx';
import { useToast } from './ui/Toast.jsx';
import { pushErrorMessage, pushPermission, pushSupport, turnOnPush } from '../utils/push';

const DISMISS_KEY = 'hm-push-card-dismissed';

function readDismissed() {
  try {
    return localStorage.getItem(DISMISS_KEY) === '1';
  } catch {
    return false;
  }
}

export default function PushCard() {
  const { t } = useTranslation();
  const toast = useToast();
  const { refreshMe } = useAuth();
  const [dismissed, setDismissed] = useState(readDismissed);
  const [busy, setBusy] = useState(false);
  const support = pushSupport();

  function dismiss() {
    setDismissed(true);
    try {
      localStorage.setItem(DISMISS_KEY, '1');
    } catch {
      // ignore
    }
  }

  if (dismissed || support === 'unsupported') return null;
  if (support === 'ok' && pushPermission() !== 'default') return null;

  async function turnOn() {
    setBusy(true);
    try {
      const result = await turnOnPush();
      if (result === 'on') {
        toast.success(t('notifications.push.turnedOn'));
        refreshMe();
      } else {
        toast.error(t('notifications.push.errors.DENIED'));
      }
      dismiss();
    } catch (err) {
      toast.error(pushErrorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="install-banner push-card" role="region" aria-label={t('notifications.push.cardTitle')}>
      <span className="install-icon">
        <BellRing size={20} aria-hidden="true" />
      </span>
      <div className="install-text">
        <strong>{t('notifications.push.cardTitle')}</strong>
        <span>{support === 'ios-install' ? t('notifications.push.iosHint') : t('notifications.push.cardText')}</span>
      </div>
      {support === 'ok' && (
        <Button size="sm" icon={BellRing} onClick={turnOn} loading={busy}>
          {t('notifications.push.turnOn')}
        </Button>
      )}
      <button type="button" className="install-close" onClick={dismiss} aria-label={t('common.dismiss')}>
        <X size={16} />
      </button>
    </div>
  );
}

// Unread notification count for the bell (owners and superadmins with an approved account).
// Refreshed every 60 seconds while the app is visible, when the app comes back to the
// foreground, and when a push notification arrives (message from the service worker).
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import api from '../api/axios';
import { useAuth } from './AuthContext.jsx';

const POLL_MS = 60 * 1000;

const NotificationContext = createContext({
  enabled: false,
  unread: 0,
  setUnread: () => {},
  refresh: () => {},
});

export function NotificationProvider({ children }) {
  const { profile } = useAuth();
  const enabled = profile?.status === 'approved' && ['owner', 'superadmin'].includes(profile?.role);
  const [unread, setUnread] = useState(0);

  const refresh = useCallback(async () => {
    if (!enabled) return;
    try {
      const res = await api.get('/notifications/unread-count');
      setUnread(res.data.count);
    } catch {
      // Keep the last count (offline, server busy, ...)
    }
  }, [enabled]);

  useEffect(() => {
    if (!enabled) {
      setUnread(0);
      return undefined;
    }
    refresh();
    const visible = () => document.visibilityState === 'visible';
    const timer = setInterval(() => {
      if (visible()) refresh();
    }, POLL_MS);
    const onForeground = () => {
      if (visible()) refresh();
    };
    const onMessage = (event) => {
      if (event.data?.type === 'hm-notification') refresh();
    };
    document.addEventListener('visibilitychange', onForeground);
    window.addEventListener('focus', onForeground);
    navigator.serviceWorker?.addEventListener('message', onMessage);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onForeground);
      window.removeEventListener('focus', onForeground);
      navigator.serviceWorker?.removeEventListener('message', onMessage);
    };
  }, [enabled, refresh]);

  const value = useMemo(() => ({ enabled, unread, setUnread, refresh }), [enabled, unread, refresh]);
  return <NotificationContext.Provider value={value}>{children}</NotificationContext.Provider>;
}

export function useNotifications() {
  return useContext(NotificationContext);
}

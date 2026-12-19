// "Install app" (PWA).
//   Android / Chrome / Edge: the browser fires "beforeinstallprompt"; we keep it and show our own
//   "Install app" button (Profile, and a dismissible banner on the dashboard).
//   iPhone / iPad: there is no install prompt, so we show a tip: "Tap Share -> Add to Home Screen".
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';

const DISMISS_KEY = 'hm-install-banner-dismissed';

// The event can fire before React starts, so listen as soon as this file loads
let earlyPrompt = null;
if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    earlyPrompt = e;
  });
}

function isStandalone() {
  return (
    window.matchMedia?.('(display-mode: standalone)').matches || window.navigator.standalone === true
  );
}

function isIos() {
  const ua = window.navigator.userAgent || '';
  // iPadOS reports itself as a Mac with touch
  return /iphone|ipad|ipod/i.test(ua) || (/Macintosh/.test(ua) && window.navigator.maxTouchPoints > 1);
}

function readDismissed() {
  try {
    return localStorage.getItem(DISMISS_KEY) === '1';
  } catch {
    return false;
  }
}

const InstallContext = createContext({
  canInstall: false,
  showIosTip: false,
  available: false,
  bannerDismissed: true,
  install: async () => false,
  dismissBanner: () => {},
});

export function InstallProvider({ children }) {
  const [promptEvent, setPromptEvent] = useState(earlyPrompt);
  const [installed, setInstalled] = useState(isStandalone);
  const [bannerDismissed, setBannerDismissed] = useState(readDismissed);

  useEffect(() => {
    const onPrompt = (e) => {
      e.preventDefault();
      earlyPrompt = e;
      setPromptEvent(e);
    };
    const onInstalled = () => {
      earlyPrompt = null;
      setPromptEvent(null);
      setInstalled(true);
    };
    window.addEventListener('beforeinstallprompt', onPrompt);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onPrompt);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  // Opens the browser's install dialog. Returns true if the user installed the app.
  const install = useCallback(async () => {
    if (!promptEvent) return false;
    promptEvent.prompt();
    const choice = await promptEvent.userChoice.catch(() => null);
    earlyPrompt = null;
    setPromptEvent(null);
    return choice?.outcome === 'accepted';
  }, [promptEvent]);

  const dismissBanner = useCallback(() => {
    setBannerDismissed(true);
    try {
      localStorage.setItem(DISMISS_KEY, '1');
    } catch {
      // ignore
    }
  }, []);

  const value = useMemo(() => {
    const canInstall = !installed && Boolean(promptEvent);
    const showIosTip = !installed && !promptEvent && isIos();
    return {
      canInstall,
      showIosTip,
      available: canInstall || showIosTip,
      bannerDismissed,
      install,
      dismissBanner,
    };
  }, [installed, promptEvent, bannerDismissed, install, dismissBanner]);

  return <InstallContext.Provider value={value}>{children}</InstallContext.Provider>;
}

export function useInstall() {
  return useContext(InstallContext);
}

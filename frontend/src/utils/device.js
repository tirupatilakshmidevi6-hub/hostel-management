// What kind of device / mode the app runs in (used by "Install app" and push notifications).

// Opened as an installed app (home screen), not in a browser tab
export function isStandalone() {
  return window.matchMedia?.('(display-mode: standalone)').matches || window.navigator.standalone === true;
}

// iPhone / iPad (iPadOS reports itself as a Mac with touch)
export function isIos() {
  const ua = window.navigator.userAgent || '';
  return /iphone|ipad|ipod/i.test(ua) || (/Macintosh/.test(ua) && window.navigator.maxTouchPoints > 1);
}

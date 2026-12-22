// Phone / browser push notifications.
//   - The permission question is asked ONLY from turnOnPush(), which must run from a tap.
//   - The service worker (public/push-sw.js, loaded by the PWA service worker) shows the
//     notification and opens the app at its link when tapped.
//   - iPhone / iPad: push works only in the installed app ("Add to Home Screen", iOS 16.4+).
import api, { getErrorMessage } from '../api/axios';
import i18n from '../i18n';
import { isIos, isStandalone } from './device';

// 'ok' | 'ios-install' (iPhone: install the app first) | 'unsupported'
export function pushSupport() {
  if (typeof window === 'undefined') return 'unsupported';
  const supported = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
  if (isIos() && !isStandalone()) return 'ios-install';
  return supported ? 'ok' : 'unsupported';
}

// 'default' (not asked yet) | 'granted' | 'denied'
export function pushPermission() {
  return typeof Notification === 'undefined' ? 'default' : Notification.permission;
}

class PushError extends Error {
  constructor(code) {
    super(code);
    this.pushCode = code;
  }
}

// Readable, translated message for an error from turnOnPush / turnOffPush
export function pushErrorMessage(error) {
  if (error?.pushCode) return i18n.t(`notifications.push.errors.${error.pushCode}`);
  return getErrorMessage(error);
}

function keyToBytes(base64) {
  const padding = '='.repeat((4 - (base64.length % 4)) % 4);
  const raw = window.atob((base64 + padding).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

// The service worker exists only in the built app (not with "npm run dev")
async function readyRegistration() {
  const timeout = new Promise((_, reject) => setTimeout(() => reject(new PushError('NO_SERVICE_WORKER')), 8000));
  return Promise.race([navigator.serviceWorker.ready, timeout]);
}

// This device's subscription, or null
export async function currentSubscription() {
  if (pushSupport() !== 'ok') return null;
  try {
    const registration = await navigator.serviceWorker.getRegistration();
    return registration ? await registration.pushManager.getSubscription() : null;
  } catch {
    return null;
  }
}

// Asks for permission, subscribes this device and saves it on the server.
// Returns 'on' or 'denied'. Throws on other problems (use pushErrorMessage).
export async function turnOnPush() {
  const support = pushSupport();
  if (support === 'ios-install') throw new PushError('IOS_INSTALL');
  if (support !== 'ok') throw new PushError('UNSUPPORTED');

  const permission = await Notification.requestPermission();
  if (permission !== 'granted') return 'denied';

  const registration = await readyRegistration();
  const { data } = await api.get('/push/public-key');
  const options = { userVisibleOnly: true, applicationServerKey: keyToBytes(data.key) };
  let subscription;
  try {
    subscription = await registration.pushManager.subscribe(options);
  } catch {
    // An old subscription made with another server key: replace it
    const old = await registration.pushManager.getSubscription();
    if (old) await old.unsubscribe().catch(() => {});
    subscription = await registration.pushManager.subscribe(options);
  }
  await api.post('/push/subscribe', subscription.toJSON());
  return 'on';
}

// Removes this device and turns push off for the account
export async function turnOffPush() {
  const subscription = await currentSubscription();
  const endpoint = subscription?.endpoint;
  if (subscription) await subscription.unsubscribe().catch(() => {});
  await api.delete('/push/subscribe', { data: endpoint ? { endpoint } : {} });
}

// Auth helpers shared by the auth pages and route guards.
import i18n from '../i18n';

const t = (key) => i18n.t(key);

// Where a logged-in user belongs, based on role, status and hostel.
export function homePath(me) {
  if (!me?.profile) return '/login';
  const { profile, hostel } = me;
  if (profile.role === 'superadmin') return '/admin/dashboard';
  if (profile.status === 'pending') return '/pending';
  if (profile.status === 'blocked') return '/blocked';
  if (!hostel) return '/create-hostel';
  return '/dashboard';
}

// Password rule: min 8 characters, at least 1 letter and 1 number. Returns a translated message or ''.
export function passwordError(password) {
  if (!password || password.length < 8) return t('errors.PASSWORD_TOO_SHORT');
  if (!/[A-Za-z]/.test(password)) return t('errors.PASSWORD_NEEDS_LETTER');
  if (!/\d/.test(password)) return t('errors.PASSWORD_NEEDS_NUMBER');
  return '';
}

export const isValidEmail = (v) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(v).trim());

// Turn Supabase Auth errors into clear, translated messages.
// Unknown errors fall back to Supabase's own (English) message.
export function authErrorMessage(error) {
  if (!error) return '';
  const code = error.code || '';
  const msg = error.message || '';

  if (code === 'invalid_credentials' || /invalid login credentials/i.test(msg)) {
    return t('errors.AUTH_INVALID_LOGIN');
  }
  if (code === 'email_not_confirmed' || /email not confirmed/i.test(msg)) {
    return t('errors.AUTH_EMAIL_NOT_CONFIRMED');
  }
  if (code === 'user_already_exists' || code === 'email_exists' || /already registered/i.test(msg)) {
    return t('errors.AUTH_USER_EXISTS');
  }
  if (code === 'same_password' || /different from the old password/i.test(msg)) {
    return t('errors.AUTH_SAME_PASSWORD');
  }
  if (code === 'over_email_send_rate_limit' || /rate limit/i.test(msg) || /security purposes/i.test(msg)) {
    return t('errors.AUTH_RATE_LIMIT');
  }
  if (code === 'weak_password') return t('errors.WEAK_PASSWORD');
  if (/fetch/i.test(msg)) return t('errors.AUTH_NETWORK');
  return msg || t('errors.UNKNOWN');
}

// Errors Supabase puts in the URL when an email link is invalid or expired.
// e.g. /login#error=access_denied&error_code=otp_expired&error_description=...
export function linkErrorFromUrl() {
  const hash = new URLSearchParams(window.location.hash.replace(/^#/, ''));
  const query = new URLSearchParams(window.location.search);
  const code = hash.get('error_code') || query.get('error_code');
  const description = hash.get('error_description') || query.get('error_description');
  if (!code && !description) return '';
  if (code === 'otp_expired') return t('errors.LINK_EXPIRED');
  return t('errors.LINK_INVALID');
}

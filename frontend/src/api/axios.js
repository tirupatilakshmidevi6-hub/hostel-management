// Axios instance used by every page. Sends the Supabase access token to the Express API.
// While a superadmin is inside /admin/hostels/:hostelId/..., it also sends "X-Hostel-Id"
// so the normal hostel routes work on that hostel. (The backend ignores it for owners.)
import axios from 'axios';
import { supabase } from './supabase';
import { managedHostelIdFromPath } from '../utils/hostelPath';
import { formatINR } from '../utils/format';
import i18n from '../i18n';

// Fired when the backend says the user's status changed, so AuthContext reloads /api/me
export const REFRESH_ME_EVENT = 'hostel:refresh-me';

// 403 error codes that mean "your account / hostel / role changed"
const STATUS_CODES = ['PENDING_APPROVAL', 'ACCOUNT_BLOCKED', 'HOSTEL_REQUIRED', 'FORBIDDEN'];

// Only from VITE_API_URL (frontend\.env locally, Vercel settings in production).
// When it is missing, main.jsx shows a clear error screen instead of the app.
const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL,
});

api.interceptors.request.use(async (config) => {
  // getSession() returns a fresh token (Supabase refreshes it when needed)
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (token) config.headers.Authorization = `Bearer ${token}`;

  const hostelId = managedHostelIdFromPath(window.location.pathname);
  if (hostelId) config.headers['X-Hostel-Id'] = String(hostelId);
  return config;
});

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const status = error.response?.status;
    const code = error.response?.data?.code;

    if (status === 401) {
      // Token missing / expired: log out; route guards send the user to /login
      await supabase.auth.signOut();
    } else if (status === 403 && STATUS_CODES.includes(code)) {
      // Approved / blocked / hostel / role changed: reload profile so guards redirect
      window.dispatchEvent(new Event(REFRESH_ME_EVENT));
    }
    return Promise.reject(error);
  }
);

// Values for the translated message, e.g. { room_no: '101' } or { amount: '₹8,500' }
function messageValues(params = {}) {
  const values = { ...params };
  if (typeof values.amount === 'number') values.amount = formatINR(values.amount);
  return values;
}

// Translated message for one error code, or '' when the app does not know the code.
function translateCode(code, params) {
  const key = `errors.${code}`;
  return code && i18n.exists(key) ? i18n.t(key, messageValues(params)) : '';
}

// Get a readable, translated error message from an Axios error.
// Uses the error "code" from the backend; falls back to the backend's English message.
export function getErrorMessage(error) {
  const data = error?.response?.data;
  if (data) {
    const codes = Array.isArray(data.codes) && data.codes.length ? data.codes : [data.code];
    const messages = codes.map((code) => translateCode(code, data.params));
    if (messages.every(Boolean)) return messages.join(' ');
    if (data.message) return data.message;
    const status = translateCode(data.code);
    if (status) return status;
  }
  if (error?.request && !error.response) return i18n.t('errors.NETWORK');
  return i18n.t('errors.UNKNOWN');
}

export default api;

// Auth state for the whole app.
//   session -> Supabase login session (null when logged out)
//   me      -> { profile, hostel } from GET /api/me (role, status, hostel, language)
//
// Language: when a user logs in, the language saved in their profile is applied once.
// If they picked a language on the login / sign-up page just before, that choice wins
// and is saved to their profile instead.
import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { supabase } from '../api/supabase';
import api, { getErrorMessage, REFRESH_ME_EVENT } from '../api/axios';
import i18n, { isLanguage } from '../i18n';

const AuthContext = createContext(null);

// Set when the language is changed while logged out (sessionStorage = this tab only)
const PICKED_KEY = 'hm-language-picked';

function pickedBeforeLogin() {
  try {
    return sessionStorage.getItem(PICKED_KEY) === '1';
  } catch {
    return false;
  }
}

function setPickedBeforeLogin(value) {
  try {
    if (value) sessionStorage.setItem(PICKED_KEY, '1');
    else sessionStorage.removeItem(PICKED_KEY);
  } catch {
    // ignore
  }
}

// Saves the language in the profile. Only approved accounts may update their profile.
function saveLanguageToProfile(profile, language) {
  if (profile?.status !== 'approved') return Promise.resolve();
  return api.put('/me', { language }).catch(() => {});
}

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null);
  const [initializing, setInitializing] = useState(true);
  const [me, setMe] = useState(null);
  const [meStatus, setMeStatus] = useState('idle'); // idle | loading | ready | error
  const [meError, setMeError] = useState('');
  const languageAppliedFor = useRef(null); // user id whose profile language was applied

  // Follow Supabase login state (also picks up tokens from email links)
  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setInitializing(false);
    });
    const { data } = supabase.auth.onAuthStateChange((event, newSession) => {
      setSession(newSession);
    });
    return () => data.subscription.unsubscribe();
  }, []);

  // Apply the profile language once per logged-in user (background reloads never change it)
  const applyProfileLanguage = useCallback((profile) => {
    if (!profile || languageAppliedFor.current === profile.id) return;
    languageAppliedFor.current = profile.id;

    if (pickedBeforeLogin()) {
      setPickedBeforeLogin(false);
      if (profile.language !== i18n.language) {
        saveLanguageToProfile(profile, i18n.language);
        setMe((current) =>
          current ? { ...current, profile: { ...current.profile, language: i18n.language } } : current
        );
      }
      return;
    }
    if (isLanguage(profile.language) && profile.language !== i18n.language) {
      i18n.changeLanguage(profile.language);
    }
  }, []);

  const loadMe = useCallback(async () => {
    // Show "Loading..." only the first time; later reloads happen in the background
    setMeStatus((s) => (s === 'ready' ? 'ready' : 'loading'));
    setMeError('');
    try {
      const res = await api.get('/me');
      setMe(res.data);
      setMeStatus('ready');
      applyProfileLanguage(res.data.profile);
    } catch (err) {
      setMe(null);
      setMeError(getErrorMessage(err));
      setMeStatus('error');
    }
  }, [applyProfileLanguage]);

  // Load profile when a user logs in (not on every token refresh)
  const userId = session?.user?.id;
  useEffect(() => {
    if (userId) {
      setMe(null);
      setMeStatus('loading');
      loadMe();
    } else {
      languageAppliedFor.current = null;
      setMe(null);
      setMeStatus('idle');
    }
  }, [userId, loadMe]);

  // Reload profile when the backend reports a status change
  useEffect(() => {
    const handler = () => {
      if (userId) loadMe();
    };
    window.addEventListener(REFRESH_ME_EVENT, handler);
    return () => window.removeEventListener(REFRESH_ME_EVENT, handler);
  }, [userId, loadMe]);

  // Language switcher: change the app language now, then remember it
  const changeLanguage = useCallback(
    (language) => {
      if (!isLanguage(language)) return;
      i18n.changeLanguage(language);
      const profile = me?.profile;
      if (!userId || !profile) {
        setPickedBeforeLogin(true);
        return;
      }
      if (profile.language === language) return;
      setMe((current) => (current ? { ...current, profile: { ...current.profile, language } } : current));
      saveLanguageToProfile(profile, language);
    },
    [me, userId]
  );

  async function logout() {
    await supabase.auth.signOut();
    setSession(null);
  }

  // 'loading' while we don't know yet, 'out' = logged out, 'error' = /api/me failed, 'in' = ready
  let authState = 'out';
  if (initializing) authState = 'loading';
  else if (session) {
    if (meStatus === 'ready' && me) authState = 'in';
    else if (meStatus === 'error') authState = 'error';
    else authState = 'loading';
  }

  return (
    <AuthContext.Provider
      value={{
        session,
        initializing,
        me,
        profile: me?.profile || null,
        hostel: me?.hostel || null,
        authState,
        meError,
        refreshMe: loadMe,
        changeLanguage,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}

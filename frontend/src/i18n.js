// Language setup (react-i18next). All text shown in the UI lives in src/locales/<lang>.json.
//   en = English (default and fallback), te = Telugu
// The chosen language is kept in localStorage and, for logged-in approved users, in their profile.
import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import en from './locales/en.json';
import te from './locales/te.json';

export const LANGUAGES = [
  { code: 'en', label: 'English' },
  { code: 'te', label: 'తెలుగు' },
];

const STORAGE_KEY = 'hm-language';
const CODES = LANGUAGES.map((l) => l.code);

export const isLanguage = (code) => CODES.includes(code);

function savedLanguage() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    return isLanguage(saved) ? saved : 'en';
  } catch {
    return 'en';
  }
}

// <html lang> switches the font (Noto Sans Telugu for te) and helps screen readers
function applyToPage(lng) {
  document.documentElement.lang = lng;
  try {
    localStorage.setItem(STORAGE_KEY, lng);
  } catch {
    // Private mode etc.: the language still works for this visit
  }
}

i18n.use(initReactI18next).init({
  resources: { en: { translation: en }, te: { translation: te } },
  lng: savedLanguage(),
  fallbackLng: 'en',
  supportedLngs: CODES,
  interpolation: { escapeValue: false }, // React already escapes
  returnNull: false,
});

applyToPage(i18n.language);
i18n.on('languageChanged', applyToPage);

// Locale for Intl date formatting
export function dateLocale() {
  return i18n.language === 'te' ? 'te-IN' : 'en-IN';
}

export default i18n;

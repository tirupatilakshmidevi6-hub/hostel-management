// Short title + text for PUSH notifications, in the user's language (profiles.language).
// The in-app list does NOT use this: the frontend translates type + params itself
// (frontend/src/locales/en.json and te.json, "notifications.types").
// Keep the wording here the same as there.

const AREAS = {
  en: { rooms: 'Rooms', residents: 'Residents', payments: 'Payments', receipts: 'Receipts' },
  te: { rooms: 'గదులు', residents: 'నివాసితులు', payments: 'చెల్లింపులు', receipts: 'రసీదులు' },
};

const TEXT = {
  en: {
    RENT_NOT_GENERATED: (p) => ['Generate rent', `Rent for ${p.month} is not generated yet. Tap to generate it.`],
    RENT_DUE_REMINDER: (p) => [
      'Rent due',
      p.count === 1
        ? `1 resident has not paid rent for ${p.month} (${p.amount} due).`
        : `${p.count} residents have not paid rent for ${p.month} (${p.amount} due).`,
    ],
    ACCOUNT_APPROVED: () => ['Account approved', 'Your account is approved. You can now use Hostel Manager.'],
    ACCOUNT_BLOCKED: () => ['Account blocked', 'Your account has been blocked. Please contact the admin.'],
    CHANGED_BY_ADMIN: (p) => [
      'Change by admin',
      {
        add: `The admin added new details in ${p.area}.`,
        edit: `The admin changed details in ${p.area}.`,
        delete: `The admin deleted details in ${p.area}.`,
      }[p.action] || `The admin changed details in ${p.area}.`,
    ],
    NEW_OWNER_SIGNUP: (p) => ['New owner', `New owner ${p.name} signed up and is waiting for approval.`],
  },
  te: {
    RENT_NOT_GENERATED: (p) => [
      'అద్దె జనరేట్ చేయండి',
      `${p.month} అద్దె ఇంకా జనరేట్ చేయలేదు. జనరేట్ చేయడానికి నొక్కండి.`,
    ],
    RENT_DUE_REMINDER: (p) => [
      'అద్దె బాకీ',
      p.count === 1
        ? `1 నివాసి ${p.month} అద్దె కట్టలేదు (${p.amount} బాకీ).`
        : `${p.count} మంది నివాసితులు ${p.month} అద్దె కట్టలేదు (${p.amount} బాకీ).`,
    ],
    ACCOUNT_APPROVED: () => ['ఖాతా ఆమోదించబడింది', 'మీ ఖాతా ఆమోదించబడింది. ఇప్పుడు మీరు Hostel Manager వాడవచ్చు.'],
    ACCOUNT_BLOCKED: () => ['ఖాతా బ్లాక్ అయింది', 'మీ ఖాతా బ్లాక్ చేయబడింది. దయచేసి అడ్మిన్‌ను సంప్రదించండి.'],
    CHANGED_BY_ADMIN: (p) => [
      'అడ్మిన్ మార్పు',
      {
        add: `అడ్మిన్ ${p.area} లో కొత్త వివరాలు చేర్చారు.`,
        edit: `అడ్మిన్ ${p.area} లో వివరాలు మార్చారు.`,
        delete: `అడ్మిన్ ${p.area} లో వివరాలు తొలగించారు.`,
      }[p.action] || `అడ్మిన్ ${p.area} లో వివరాలు మార్చారు.`,
    ],
    NEW_OWNER_SIGNUP: (p) => ['కొత్త యజమాని', `కొత్త యజమాని ${p.name} సైన్ అప్ చేశారు, ఆమోదం కోసం వేచి ఉన్నారు.`],
  },
};

// '2026-12' -> 'December 2026' / 'డిసెంబర్ 2026'
function monthLabel(month, lang) {
  if (!/^\d{4}-\d{2}$/.test(String(month || ''))) return String(month || '');
  return new Intl.DateTimeFormat(lang === 'te' ? 'te-IN' : 'en-IN', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(`${month}-01T00:00:00Z`));
}

// 38500 -> '₹38,500'
const inr = (n) => `₹${Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;

// Returns { title, body } for a notification, or null for an unknown type.
function pushText(type, params = {}, language = 'en') {
  const lang = language === 'te' ? 'te' : 'en';
  const make = TEXT[lang][type];
  if (!make) return null;
  const values = {
    ...params,
    month: monthLabel(params.month, lang),
    amount: inr(params.amount),
    area: AREAS[lang][params.area] || params.area,
  };
  const [title, body] = make(values);
  return { title, body };
}

module.exports = { pushText };

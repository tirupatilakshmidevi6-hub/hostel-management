// Profile, like phone settings.
//   Top card: avatar, name, email, role, hostel name
//   Account: Full name, Phone, Email (read only), Change password
//   Hostel (owners): Hostel name, Address, City, Hostel phone, Receipt prefix, Rent due day
//   Notifications: Push notifications on / off (this device)
//   App: Language, Theme (light / dark, this device), Install app (only when it can be installed), App version
//   Logout
// Tapping a row opens a small sheet to change that value. Saving shows a toast.
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  BellRing,
  Building2,
  CalendarClock,
  ChevronRight,
  Download,
  Info,
  KeyRound,
  Languages,
  LogOut,
  Mail,
  MapPin,
  MapPinned,
  Moon,
  Phone,
  PhoneCall,
  ReceiptText,
  Sun,
  UserRound,
} from 'lucide-react';
import api, { getErrorMessage } from '../api/axios';
import { supabase } from '../api/supabase';
import { useAuth } from '../context/AuthContext.jsx';
import { useInstall } from '../context/InstallContext.jsx';
import { THEMES, useTheme } from '../context/ThemeContext.jsx';
import { LANGUAGES } from '../i18n';
import PasswordInput from '../components/PasswordInput.jsx';
import Alert from '../components/ui/Alert.jsx';
import Avatar from '../components/ui/Avatar.jsx';
import Badge from '../components/ui/Badge.jsx';
import Button from '../components/ui/Button.jsx';
import Field from '../components/ui/Field.jsx';
import Modal from '../components/ui/Modal.jsx';
import PageHeader from '../components/ui/PageHeader.jsx';
import { useToast } from '../components/ui/Toast.jsx';
import { authErrorMessage, passwordError } from '../utils/auth';
import {
  currentSubscription,
  pushErrorMessage,
  pushPermission,
  pushSupport,
  turnOffPush,
  turnOnPush,
} from '../utils/push';

/* global __APP_VERSION__ */
const APP_VERSION = typeof __APP_VERSION__ === 'string' ? __APP_VERSION__ : '1.0.0';

export default function Profile() {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const toast = useToast();
  const { profile, hostel, refreshMe, logout, changeLanguage } = useAuth();
  const install = useInstall();
  const { theme, setTheme } = useTheme();
  const [sheet, setSheet] = useState(null); // which row is open
  const isOwner = profile?.role === 'owner';
  const ownHostel = isOwner ? hostel : null;

  function done(text) {
    setSheet(null);
    toast.success(text);
  }

  // Account fields: PUT /me needs both name and phone
  async function saveMe(changes) {
    await api.put('/me', { full_name: profile.full_name, phone: profile.phone || '', ...changes });
    await refreshMe();
  }

  // Hostel fields: PUT /hostel needs the full details
  async function saveHostel(changes) {
    await api.put('/hostel', {
      name: ownHostel.name,
      address: ownHostel.address || '',
      city: ownHostel.city || '',
      phone: ownHostel.phone || '',
      receipt_prefix: ownHostel.receipt_prefix || '',
      ...changes,
    });
    await refreshMe();
  }

  async function handleLogout() {
    await logout();
    navigate('/login', { replace: true });
  }

  const language = LANGUAGES.find((l) => l.code === i18n.language) || LANGUAGES[0];
  const isAdmin = profile?.role === 'superadmin';

  // Field editors: [row key] -> settings for EditFieldSheet
  const editors = {
    full_name: {
      title: t('common.fullName'),
      value: profile.full_name || '',
      maxLength: 100,
      autoComplete: 'name',
      validate: (v) => (!v.trim() ? t('errors.FULL_NAME_REQUIRED') : ''),
      save: (v) => saveMe({ full_name: v.trim() }),
      toast: t('profile.toast.detailsSaved'),
    },
    phone: {
      title: t('common.phone'),
      value: profile.phone || '',
      maxLength: 10,
      inputMode: 'numeric',
      placeholder: t('common.tenDigits'),
      autoComplete: 'tel',
      validate: (v) => (!/^\d{10}$/.test(v.trim()) ? t('errors.INVALID_PHONE') : ''),
      save: (v) => saveMe({ phone: v.trim() }),
      toast: t('profile.toast.detailsSaved'),
    },
  };
  if (ownHostel) {
    Object.assign(editors, {
      hostel_name: {
        title: t('common.hostel.name'),
        value: ownHostel.name || '',
        maxLength: 100,
        validate: (v) => (!v.trim() ? t('errors.HOSTEL_NAME_REQUIRED') : ''),
        save: (v) => saveHostel({ name: v.trim() }),
        toast: t('profile.toast.hostelSaved'),
      },
      address: {
        title: t('common.hostel.address'),
        value: ownHostel.address || '',
        multiline: true,
        save: (v) => saveHostel({ address: v.trim() }),
        toast: t('profile.toast.hostelSaved'),
      },
      city: {
        title: t('common.hostel.city'),
        value: ownHostel.city || '',
        maxLength: 50,
        save: (v) => saveHostel({ city: v.trim() }),
        toast: t('profile.toast.hostelSaved'),
      },
      hostel_phone: {
        title: t('common.hostel.phone'),
        value: ownHostel.phone || '',
        maxLength: 10,
        inputMode: 'numeric',
        placeholder: t('common.tenDigits'),
        validate: (v) => (v.trim() && !/^\d{10}$/.test(v.trim()) ? t('errors.INVALID_PHONE') : ''),
        save: (v) => saveHostel({ phone: v.trim() }),
        toast: t('profile.toast.hostelSaved'),
      },
      receipt_prefix: {
        title: t('profile.receiptPrefix'),
        hint: t('profile.receiptPrefixHint', { example: `${ownHostel.receipt_prefix || 'SVWP'}-0001` }),
        value: ownHostel.receipt_prefix || '',
        maxLength: 10,
        uppercase: true,
        validate: (v) => (!/^[A-Z0-9]{1,10}$/.test(v.trim()) ? t('errors.INVALID_RECEIPT_PREFIX') : ''),
        save: (v) => saveHostel({ receipt_prefix: v.trim() }),
        toast: t('profile.toast.hostelSaved'),
      },
      rent_due_day: {
        title: t('profile.rentDueDay'),
        hint: t('profile.rentDueDayHint'),
        value: String(ownHostel.rent_due_day || 5),
        maxLength: 2,
        inputMode: 'numeric',
        validate: (v) => {
          const day = Number(v.trim());
          return !/^\d{1,2}$/.test(v.trim()) || day < 1 || day > 28 ? t('errors.INVALID_RENT_DUE_DAY') : '';
        },
        save: (v) => saveHostel({ rent_due_day: Number(v.trim()) }),
        toast: t('profile.toast.hostelSaved'),
      },
    });
  }

  const editor = sheet && editors[sheet];

  return (
    <div className="page profile-page">
      <PageHeader title={t('profile.title')} />

      <section className="card profile-top">
        <Avatar name={profile.full_name} size="lg" />
        <div className="min-0 stack gap-4">
          <h2 className="profile-top-name">{profile.full_name}</h2>
          <div className="muted small profile-top-email">{profile.email}</div>
          <div className="row gap-8 wrap">
            <Badge tone="primary">{t(isAdmin ? 'common.roles.superadmin' : 'common.roles.owner')}</Badge>
            {ownHostel && (
              <span className="small muted row gap-4">
                <Building2 size={14} aria-hidden="true" /> {ownHostel.name}
              </span>
            )}
          </div>
        </div>
      </section>

      <SettingsGroup title={t('profile.sections.account')}>
        <SettingsRow icon={UserRound} label={t('common.fullName')} value={profile.full_name} onClick={() => setSheet('full_name')} />
        <SettingsRow icon={Phone} label={t('common.phone')} value={profile.phone || '-'} onClick={() => setSheet('phone')} />
        <SettingsRow icon={Mail} label={t('common.email')} value={profile.email} hint={t('profile.emailHint')} />
        <SettingsRow icon={KeyRound} label={t('profile.password.title')} onClick={() => setSheet('password')} />
      </SettingsGroup>

      {ownHostel && (
        <SettingsGroup title={t('profile.sections.hostel')}>
          <SettingsRow icon={Building2} label={t('common.hostel.name')} value={ownHostel.name} onClick={() => setSheet('hostel_name')} />
          <SettingsRow icon={MapPin} label={t('common.hostel.address')} value={ownHostel.address || '-'} onClick={() => setSheet('address')} />
          <SettingsRow icon={MapPinned} label={t('common.hostel.city')} value={ownHostel.city || '-'} onClick={() => setSheet('city')} />
          <SettingsRow icon={PhoneCall} label={t('common.hostel.phone')} value={ownHostel.phone || '-'} onClick={() => setSheet('hostel_phone')} />
          <SettingsRow
            icon={ReceiptText}
            label={t('profile.receiptPrefix')}
            value={ownHostel.receipt_prefix || '-'}
            onClick={() => setSheet('receipt_prefix')}
          />
          <SettingsRow
            icon={CalendarClock}
            label={t('profile.rentDueDay')}
            value={t('profile.rentDueDayValue', { day: ownHostel.rent_due_day || 5 })}
            onClick={() => setSheet('rent_due_day')}
          />
        </SettingsGroup>
      )}

      <SettingsGroup title={t('profile.sections.notifications')}>
        <PushRow />
      </SettingsGroup>

      <SettingsGroup title={t('profile.sections.app')}>
        <SettingsRow icon={Languages} label={t('common.language')} value={language.label} onClick={() => setSheet('language')} />
        <SettingsRow
          icon={theme === 'dark' ? Moon : Sun}
          label={t('theme.title')}
          value={t(`theme.${theme}`)}
          onClick={() => setSheet('theme')}
        />
        {install.available && (
          <SettingsRow
            icon={Download}
            label={t('pwa.install.button')}
            onClick={async () => {
              if (install.canInstall) {
                if (await install.install()) toast.success(t('pwa.install.done'));
              } else setSheet('iosTip');
            }}
          />
        )}
        <SettingsRow icon={Info} label={t('profile.version')} value={APP_VERSION} />
      </SettingsGroup>

      <div className="settings-group">
        <SettingsRow icon={LogOut} label={t('sidebar.logout')} onClick={handleLogout} danger chevron={false} />
      </div>

      {editor && <EditFieldSheet {...editor} onClose={() => setSheet(null)} onDone={() => done(editor.toast)} />}
      {sheet === 'password' && <PasswordSheet onClose={() => setSheet(null)} onDone={done} />}
      {sheet === 'language' && (
        <Modal title={t('common.language')} onClose={() => setSheet(null)} size="sm">
          <div className="language-options" role="radiogroup" aria-label={t('common.language')}>
            {LANGUAGES.map(({ code, label }) => (
              <button
                key={code}
                type="button"
                role="radio"
                lang={code}
                aria-checked={i18n.language === code}
                className={`language-option ${i18n.language === code ? 'active' : ''}`}
                onClick={() => {
                  changeLanguage(code);
                  setSheet(null);
                  toast.success(i18n.t('profile.toast.languageSaved', { lng: code }));
                }}
              >
                {label}
              </button>
            ))}
          </div>
        </Modal>
      )}
      {sheet === 'theme' && (
        <Modal title={t('theme.title')} onClose={() => setSheet(null)} size="sm">
          <div className="language-options" role="radiogroup" aria-label={t('theme.title')}>
            {THEMES.map((code) => {
              const Icon = code === 'dark' ? Moon : Sun;
              return (
                <button
                  key={code}
                  type="button"
                  role="radio"
                  aria-checked={theme === code}
                  className={`language-option theme-option ${theme === code ? 'active' : ''}`}
                  onClick={() => {
                    setTheme(code);
                    setSheet(null);
                  }}
                >
                  <Icon size={18} aria-hidden="true" />
                  {t(`theme.${code}`)}
                </button>
              );
            })}
          </div>
        </Modal>
      )}
      {sheet === 'iosTip' && (
        <Modal title={t('pwa.install.button')} onClose={() => setSheet(null)} size="sm">
          <p className="ios-tip">{t('pwa.install.iosTip')}</p>
        </Modal>
      )}
    </div>
  );
}

function SettingsGroup({ title, children }) {
  return (
    <section className="settings-section">
      <h2 className="settings-title">{title}</h2>
      <div className="settings-group">{children}</div>
    </section>
  );
}

function SettingsRow({ icon: Icon, label, value, hint, onClick, danger = false, chevron = true }) {
  const content = (
    <>
      <span className="settings-icon">
        <Icon size={18} aria-hidden="true" />
      </span>
      <span className="settings-text">
        <span className="settings-label">{label}</span>
        {hint && <span className="settings-hint">{hint}</span>}
      </span>
      {value !== undefined && <span className="settings-value">{value}</span>}
      {onClick && chevron && <ChevronRight size={18} className="settings-chevron" aria-hidden="true" />}
    </>
  );
  if (!onClick) return <div className="settings-row">{content}</div>;
  return (
    <button type="button" className={`settings-row ${danger ? 'danger' : ''}`} onClick={onClick}>
      {content}
    </button>
  );
}

// Push notifications on / off for THIS device.
// On = the browser allows notifications, this device is subscribed and the account wants push.
// Turning it on asks for permission (only now, after the tap) and subscribes this device;
// turning it off removes this device and stops push for the account.
function PushRow() {
  const { t } = useTranslation();
  const toast = useToast();
  const { profile, refreshMe } = useAuth();
  const support = pushSupport();
  const [on, setOn] = useState(false);
  const [checking, setChecking] = useState(support === 'ok');
  const [busy, setBusy] = useState(false);
  const [permission, setPermission] = useState(pushPermission);

  useEffect(() => {
    if (support !== 'ok') return undefined;
    let active = true;
    currentSubscription().then((subscription) => {
      if (!active) return;
      setOn(Boolean(subscription) && pushPermission() === 'granted' && profile.notify_push !== false);
      setChecking(false);
    });
    return () => {
      active = false;
    };
  }, [support, profile.notify_push]);

  async function toggle() {
    setBusy(true);
    try {
      if (on) {
        await turnOffPush();
        setOn(false);
        toast.success(t('notifications.push.turnedOff'));
      } else {
        const result = await turnOnPush();
        setPermission(pushPermission());
        if (result === 'on') {
          setOn(true);
          toast.success(t('notifications.push.turnedOn'));
        } else {
          toast.error(t('notifications.push.errors.DENIED'));
        }
      }
      refreshMe();
    } catch (err) {
      toast.error(pushErrorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  let hint = t('notifications.push.hint');
  if (support === 'ios-install') hint = t('notifications.push.iosHint');
  else if (support === 'unsupported') hint = t('notifications.push.errors.UNSUPPORTED');
  else if (permission === 'denied' && !on) hint = t('notifications.push.errors.DENIED');
  const disabled = support !== 'ok' || checking || busy || (permission === 'denied' && !on);

  return (
    <div className="settings-row">
      <span className="settings-icon">
        <BellRing size={18} aria-hidden="true" />
      </span>
      <span className="settings-text">
        <span className="settings-label" id="push-label">
          {t('notifications.push.title')}
        </span>
        <span className="settings-hint">{hint}</span>
      </span>
      <button
        type="button"
        role="switch"
        className={`switch ${on ? 'on' : ''}`}
        aria-checked={on}
        aria-labelledby="push-label"
        disabled={disabled}
        onClick={toggle}
      >
        <span className="switch-knob" />
      </button>
    </div>
  );
}

// Small sheet with one input. validate(value) returns an error text or ''.
function EditFieldSheet({
  title,
  hint,
  value,
  multiline = false,
  uppercase = false,
  maxLength,
  inputMode,
  placeholder,
  autoComplete,
  validate,
  save,
  onClose,
  onDone,
}) {
  const { t } = useTranslation();
  const [text, setText] = useState(value);
  const [fieldError, setFieldError] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    const problem = validate ? validate(text) : '';
    setFieldError(problem);
    if (problem) return;
    setSaving(true);
    try {
      await save(text);
      onDone();
    } catch (err) {
      setError(getErrorMessage(err));
      setSaving(false);
    }
  }

  const inputProps = {
    value: text,
    onChange: (e) => setText(uppercase ? e.target.value.toUpperCase() : e.target.value),
    maxLength,
    inputMode,
    placeholder,
    autoComplete,
    autoFocus: true,
    'aria-invalid': Boolean(fieldError) || undefined,
  };

  return (
    <Modal title={title} onClose={saving ? () => {} : onClose} size="sm">
      <form className="form" onSubmit={handleSubmit} noValidate>
        <Alert>{error}</Alert>
        <Field label={title} error={fieldError} hint={hint}>
          {multiline ? <textarea rows={3} {...inputProps} /> : <input {...inputProps} />}
        </Field>
        <div className="form-actions">
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            {t('common.cancel')}
          </Button>
          <Button type="submit" loading={saving}>
            {t('common.save')}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

function PasswordSheet({ onClose, onDone }) {
  const { t } = useTranslation();
  const { session } = useAuth();
  const [form, setForm] = useState({ current: '', password: '', confirm: '' });
  const [errors, setErrors] = useState({});
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    const next = {};
    if (!form.current) next.current = t('profile.password.currentRequired');
    const pwError = passwordError(form.password);
    if (pwError) next.password = pwError;
    else if (form.password !== form.confirm) next.confirm = t('auth.passwordsDontMatch');
    setErrors(next);
    if (Object.keys(next).length) return;

    setSaving(true);
    // Check the current password first
    const { error: checkError } = await supabase.auth.signInWithPassword({
      email: session.user.email,
      password: form.current,
    });
    if (checkError) {
      setSaving(false);
      const wrongPassword =
        checkError.code === 'invalid_credentials' || /invalid login credentials/i.test(checkError.message || '');
      if (wrongPassword) setErrors({ current: t('profile.password.currentWrong') });
      else setError(authErrorMessage(checkError));
      return;
    }

    const { error: updateError } = await supabase.auth.updateUser({ password: form.password });
    setSaving(false);
    if (updateError) {
      setError(authErrorMessage(updateError));
      return;
    }
    onDone(t('profile.toast.passwordChanged'));
  }

  return (
    <Modal title={t('profile.password.title')} onClose={saving ? () => {} : onClose} size="sm">
      <form className="form" onSubmit={handleSubmit} noValidate>
        <Alert>{error}</Alert>
        <Field label={t('profile.password.current')} error={errors.current}>
          <PasswordInput
            value={form.current}
            onChange={(e) => setForm({ ...form, current: e.target.value })}
            placeholder={t('profile.password.current')}
            autoComplete="current-password"
            invalid={Boolean(errors.current)}
            autoFocus
          />
        </Field>
        <Field label={t('auth.newPassword')} error={errors.password} hint={t('auth.passwordHint')}>
          <PasswordInput
            value={form.password}
            onChange={(e) => setForm({ ...form, password: e.target.value })}
            placeholder={t('auth.newPassword')}
            autoComplete="new-password"
            invalid={Boolean(errors.password)}
          />
        </Field>
        <Field label={t('auth.confirmNewPassword')} error={errors.confirm}>
          <PasswordInput
            value={form.confirm}
            onChange={(e) => setForm({ ...form, confirm: e.target.value })}
            placeholder={t('auth.confirmNewPassword')}
            autoComplete="new-password"
            invalid={Boolean(errors.confirm)}
          />
        </Field>
        <div className="form-actions">
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            {t('common.cancel')}
          </Button>
          <Button type="submit" loading={saving}>
            {t('common.save')}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

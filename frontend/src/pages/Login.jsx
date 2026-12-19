import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { LogIn } from 'lucide-react';
import { supabase } from '../api/supabase';
import AuthLayout from '../components/AuthLayout.jsx';
import PasswordInput from '../components/PasswordInput.jsx';
import Alert from '../components/ui/Alert.jsx';
import Button from '../components/ui/Button.jsx';
import Field from '../components/ui/Field.jsx';
import { authErrorMessage, isValidEmail, linkErrorFromUrl } from '../utils/auth';

export default function Login() {
  const { t } = useTranslation();
  const location = useLocation();
  const [form, setForm] = useState({ email: '', password: '' });
  const [errors, setErrors] = useState({});
  const [loading, setLoading] = useState(false);
  // Message from another page (e.g. "Password updated") or from an expired email link
  const [message, setMessage] = useState(() => {
    const linkError = linkErrorFromUrl();
    if (linkError) return { type: 'error', text: linkError };
    return location.state?.messageKey ? { type: 'success', key: location.state.messageKey } : null;
  });

  async function handleSubmit(e) {
    e.preventDefault();
    setMessage(null);
    const found = {};
    if (!form.email.trim()) found.email = t('auth.login.emailRequired');
    else if (!isValidEmail(form.email)) found.email = t('errors.INVALID_EMAIL');
    if (!form.password) found.password = t('auth.login.passwordRequired');
    setErrors(found);
    if (Object.keys(found).length > 0) return;

    setLoading(true);
    const { error } = await supabase.auth.signInWithPassword({
      email: form.email.trim(),
      password: form.password,
    });
    if (error) {
      setMessage({ type: 'error', text: authErrorMessage(error) });
      setLoading(false);
    }
    // On success the route guard sends the user to the right page
  }

  return (
    <AuthLayout title={t('auth.login.title')} subtitle={t('auth.login.subtitle')}>
      {message && <Alert type={message.type}>{message.key ? t(message.key) : message.text}</Alert>}

      <form className="form" onSubmit={handleSubmit} noValidate>
        <Field label={t('common.email')} error={errors.email}>
          <input
            type="email"
            value={form.email}
            onChange={(e) => setForm({ ...form, email: e.target.value })}
            placeholder={t('auth.emailPlaceholder')}
            autoComplete="email"
            autoFocus
            aria-invalid={Boolean(errors.email) || undefined}
          />
        </Field>

        <div className="stack gap-4">
          <Field label={t('auth.password')} error={errors.password}>
            <PasswordInput
              value={form.password}
              onChange={(e) => setForm({ ...form, password: e.target.value })}
              autoComplete="current-password"
              invalid={Boolean(errors.password)}
            />
          </Field>
          <Link to="/forgot-password" className="text-link align-end">
            {t('auth.login.forgot')}
          </Link>
        </div>

        <Button type="submit" icon={LogIn} block loading={loading}>
          {t('auth.login.submit')}
        </Button>
      </form>

      <p className="auth-footer">
        {t('auth.login.newOwner')} <Link to="/signup">{t('auth.login.createAccount')}</Link>
      </p>
    </AuthLayout>
  );
}

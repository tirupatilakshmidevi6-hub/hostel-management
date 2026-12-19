import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { UserPlus } from 'lucide-react';
import { supabase } from '../api/supabase';
import AuthLayout from '../components/AuthLayout.jsx';
import PasswordInput from '../components/PasswordInput.jsx';
import Alert from '../components/ui/Alert.jsx';
import Button from '../components/ui/Button.jsx';
import Field from '../components/ui/Field.jsx';
import { authErrorMessage, isValidEmail, passwordError } from '../utils/auth';

function validate(form, t) {
  const errors = {};
  if (!form.full_name.trim()) errors.full_name = t('errors.FULL_NAME_REQUIRED');
  if (!/^\d{10}$/.test(form.phone.trim())) errors.phone = t('errors.INVALID_PHONE');
  if (!isValidEmail(form.email)) errors.email = t('errors.INVALID_EMAIL');
  const pwError = passwordError(form.password);
  if (pwError) errors.password = pwError;
  if (!form.confirm) errors.confirm = t('auth.signup.confirmRequired');
  else if (form.password !== form.confirm) errors.confirm = t('auth.passwordsDontMatch');
  return errors;
}

export default function Signup() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [form, setForm] = useState({ full_name: '', phone: '', email: '', password: '', confirm: '' });
  const [errors, setErrors] = useState({});
  const [serverError, setServerError] = useState('');
  const [loading, setLoading] = useState(false);

  const setField = (field, value) => setForm((f) => ({ ...f, [field]: value }));

  async function handleSubmit(e) {
    e.preventDefault();
    setServerError('');
    const found = validate(form, t);
    setErrors(found);
    if (Object.keys(found).length > 0) return;

    setLoading(true);
    const email = form.email.trim();
    const { data, error } = await supabase.auth.signUp({
      email,
      password: form.password,
      options: {
        // Saved in raw_user_meta_data; the database trigger copies it to profiles
        data: { full_name: form.full_name.trim(), phone: form.phone.trim() },
        // Where the verification link sends the user
        emailRedirectTo: `${window.location.origin}/login`,
      },
    });
    setLoading(false);

    if (error) {
      setServerError(authErrorMessage(error));
      return;
    }
    // With "Confirm email" ON, Supabase returns a user with no identities if the email is taken
    if (data.user && data.user.identities && data.user.identities.length === 0) {
      setServerError(t('errors.AUTH_USER_EXISTS'));
      return;
    }
    navigate('/verify-email', { state: { email } });
  }

  const invalid = (field) => Boolean(errors[field]) || undefined;

  return (
    <AuthLayout title={t('auth.signup.title')} subtitle={t('auth.signup.subtitle')}>
      <Alert>{serverError}</Alert>

      <form className="form" onSubmit={handleSubmit} noValidate>
        <Field label={t('common.fullName')} error={errors.full_name}>
          <input
            value={form.full_name}
            onChange={(e) => setField('full_name', e.target.value)}
            maxLength={100}
            autoComplete="name"
            autoFocus
            aria-invalid={invalid('full_name')}
          />
        </Field>
        <Field label={t('common.phone')} error={errors.phone}>
          <input
            value={form.phone}
            onChange={(e) => setField('phone', e.target.value)}
            maxLength={10}
            inputMode="numeric"
            placeholder={t('common.tenDigits')}
            autoComplete="tel"
            aria-invalid={invalid('phone')}
          />
        </Field>
        <Field label={t('common.email')} error={errors.email}>
          <input
            type="email"
            value={form.email}
            onChange={(e) => setField('email', e.target.value)}
            placeholder={t('auth.emailPlaceholder')}
            autoComplete="email"
            aria-invalid={invalid('email')}
          />
        </Field>
        <Field label={t('auth.password')} error={errors.password} hint={t('auth.passwordHint')}>
          <PasswordInput
            value={form.password}
            onChange={(e) => setField('password', e.target.value)}
            autoComplete="new-password"
            invalid={Boolean(errors.password)}
          />
        </Field>
        <Field label={t('auth.confirmPassword')} error={errors.confirm}>
          <PasswordInput
            value={form.confirm}
            onChange={(e) => setField('confirm', e.target.value)}
            placeholder={t('auth.confirmPassword')}
            autoComplete="new-password"
            invalid={Boolean(errors.confirm)}
          />
        </Field>

        <Button type="submit" icon={UserPlus} block loading={loading}>
          {t('auth.signup.submit')}
        </Button>
      </form>

      <p className="auth-footer">
        {t('auth.signup.haveAccount')} <Link to="/login">{t('auth.login.submit')}</Link>
      </p>
    </AuthLayout>
  );
}

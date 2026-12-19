// Opened from the password reset email. Supabase logs the user in from the link,
// then they set a new password here.
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ArrowLeft, KeyRound, TriangleAlert } from 'lucide-react';
import { supabase } from '../api/supabase';
import { useAuth } from '../context/AuthContext.jsx';
import AuthLayout from '../components/AuthLayout.jsx';
import PasswordInput from '../components/PasswordInput.jsx';
import Alert from '../components/ui/Alert.jsx';
import Button from '../components/ui/Button.jsx';
import Field from '../components/ui/Field.jsx';
import { Skeleton } from '../components/ui/Skeleton.jsx';
import { authErrorMessage, linkErrorFromUrl, passwordError } from '../utils/auth';

export default function ResetPassword() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { session, initializing, logout } = useAuth();
  const [linkError] = useState(linkErrorFromUrl);
  const [form, setForm] = useState({ password: '', confirm: '' });
  const [errors, setErrors] = useState({});
  const [serverError, setServerError] = useState('');
  const [loading, setLoading] = useState(false);

  if (initializing) {
    return (
      <AuthLayout title={t('auth.reset.title')}>
        <Skeleton height={44} />
        <Skeleton height={44} />
      </AuthLayout>
    );
  }

  // Expired / used link, or page opened without the link
  if (linkError || !session) {
    return (
      <AuthLayout title={t('auth.reset.invalidTitle')} icon={TriangleAlert}>
        <Alert>
          {linkError || t('auth.reset.invalidText')} {t('auth.reset.requestAgain')}
        </Alert>
        <Button to="/forgot-password" block>
          {t('auth.reset.newLink')}
        </Button>
        <p className="auth-footer">
          <Link to="/login" className="inline-icon-link">
            <ArrowLeft size={16} /> {t('auth.backToLogin')}
          </Link>
        </p>
      </AuthLayout>
    );
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setServerError('');
    const found = {};
    const pwError = passwordError(form.password);
    if (pwError) found.password = pwError;
    if (form.password !== form.confirm) found.confirm = t('auth.passwordsDontMatch');
    setErrors(found);
    if (Object.keys(found).length > 0) return;

    setLoading(true);
    const { error } = await supabase.auth.updateUser({ password: form.password });
    if (error) {
      setLoading(false);
      setServerError(authErrorMessage(error));
      return;
    }
    // Log out so the user logs in again with the new password
    await logout();
    navigate('/login', { replace: true, state: { messageKey: 'auth.reset.done' } });
  }

  return (
    <AuthLayout title={t('auth.reset.title')} subtitle={session.user?.email}>
      <Alert>{serverError}</Alert>
      <form className="form" onSubmit={handleSubmit} noValidate>
        <Field label={t('auth.newPassword')} error={errors.password} hint={t('auth.passwordHint')}>
          <PasswordInput
            value={form.password}
            onChange={(e) => setForm({ ...form, password: e.target.value })}
            placeholder={t('auth.newPassword')}
            autoComplete="new-password"
            autoFocus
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
        <Button type="submit" icon={KeyRound} block loading={loading}>
          {t('auth.reset.submit')}
        </Button>
      </form>
    </AuthLayout>
  );
}

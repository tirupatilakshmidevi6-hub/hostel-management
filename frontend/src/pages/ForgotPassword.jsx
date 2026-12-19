import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ArrowLeft, Mail } from 'lucide-react';
import { supabase } from '../api/supabase';
import AuthLayout from '../components/AuthLayout.jsx';
import Alert from '../components/ui/Alert.jsx';
import Button from '../components/ui/Button.jsx';
import Field from '../components/ui/Field.jsx';
import { authErrorMessage, isValidEmail } from '../utils/auth';

export default function ForgotPassword() {
  const { t } = useTranslation();
  const [email, setEmail] = useState('');
  const [error, setError] = useState('');
  const [message, setMessage] = useState(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setMessage(null);
    if (!isValidEmail(email)) {
      setError(t('errors.INVALID_EMAIL'));
      return;
    }
    setError('');

    setLoading(true);
    const { error: resetError } = await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: `${window.location.origin}/reset-password`,
    });
    setLoading(false);

    if (resetError) {
      setMessage({ type: 'error', text: authErrorMessage(resetError) });
      return;
    }
    setMessage({ type: 'success', key: 'auth.forgot.sent' });
  }

  return (
    <AuthLayout title={t('auth.forgot.title')} subtitle={t('auth.forgot.subtitle')}>
      {message && <Alert type={message.type}>{message.key ? t(message.key) : message.text}</Alert>}

      <form className="form" onSubmit={handleSubmit} noValidate>
        <Field label={t('common.email')} error={error}>
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder={t('auth.emailPlaceholder')}
            autoComplete="email"
            autoFocus
            aria-invalid={Boolean(error) || undefined}
          />
        </Field>
        <Button type="submit" icon={Mail} block loading={loading}>
          {t('auth.forgot.submit')}
        </Button>
      </form>

      <p className="auth-footer">
        <Link to="/login" className="inline-icon-link">
          <ArrowLeft size={16} /> {t('auth.backToLogin')}
        </Link>
      </p>
    </AuthLayout>
  );
}

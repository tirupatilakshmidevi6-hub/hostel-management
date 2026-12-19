import { useLocation } from 'react-router-dom';
import { Trans, useTranslation } from 'react-i18next';
import { MailCheck } from 'lucide-react';
import AuthLayout from '../components/AuthLayout.jsx';
import Alert from '../components/ui/Alert.jsx';
import Button from '../components/ui/Button.jsx';

export default function VerifyEmail() {
  const { t } = useTranslation();
  const location = useLocation();
  const email = location.state?.email;

  return (
    <AuthLayout title={t('auth.verify.title')} icon={MailCheck}>
      <Alert type="success">{t('auth.verify.alert')}</Alert>
      <p className="center-text">
        {email ? (
          <Trans i18nKey="auth.verify.sentTo" values={{ email }} components={{ b: <strong /> }} />
        ) : (
          t('auth.verify.sentToYou')
        )}
      </p>
      <p className="muted small center-text">{t('auth.verify.help')}</p>
      <Button to="/login" block>
        {t('auth.verify.goToLogin')}
      </Button>
    </AuthLayout>
  );
}

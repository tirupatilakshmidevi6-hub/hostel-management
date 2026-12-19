import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Hourglass, LogOut } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import AuthLayout from '../components/AuthLayout.jsx';
import Alert from '../components/ui/Alert.jsx';
import Button from '../components/ui/Button.jsx';

export default function Pending() {
  const { t } = useTranslation();
  const { profile, logout } = useAuth();
  const navigate = useNavigate();

  async function handleLogout() {
    await logout();
    navigate('/login', { replace: true });
  }

  return (
    <AuthLayout title={t('auth.pending.title')} icon={Hourglass}>
      <Alert type="warning">{t('auth.pending.alert')}</Alert>
      <p className="center-text">{t('auth.pending.text', { name: profile?.full_name || '' })}</p>
      <p className="muted small center-text">{t('auth.pending.help')}</p>
      <Button variant="secondary" icon={LogOut} block onClick={handleLogout}>
        {t('sidebar.logout')}
      </Button>
    </AuthLayout>
  );
}

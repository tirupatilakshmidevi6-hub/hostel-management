import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Ban, LogOut } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import AuthLayout from '../components/AuthLayout.jsx';
import Alert from '../components/ui/Alert.jsx';
import Button from '../components/ui/Button.jsx';

export default function Blocked() {
  const { t } = useTranslation();
  const { logout } = useAuth();
  const navigate = useNavigate();

  async function handleLogout() {
    await logout();
    navigate('/login', { replace: true });
  }

  return (
    <AuthLayout title={t('auth.blocked.title')} icon={Ban}>
      <Alert>{t('auth.blocked.alert')}</Alert>
      <p className="center-text">{t('auth.blocked.text')}</p>
      <Button variant="secondary" icon={LogOut} block onClick={handleLogout}>
        {t('sidebar.logout')}
      </Button>
    </AuthLayout>
  );
}

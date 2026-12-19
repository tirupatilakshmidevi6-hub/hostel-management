import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Building2, LogOut } from 'lucide-react';
import api, { getErrorMessage } from '../api/axios';
import { useAuth } from '../context/AuthContext.jsx';
import AuthLayout from '../components/AuthLayout.jsx';
import HostelFields, { emptyHostel, hostelFormErrors } from '../components/HostelFields.jsx';
import Alert from '../components/ui/Alert.jsx';
import Button from '../components/ui/Button.jsx';
import { useToast } from '../components/ui/Toast.jsx';

export default function CreateHostel() {
  const { t } = useTranslation();
  const { profile, refreshMe, logout } = useAuth();
  const navigate = useNavigate();
  const toast = useToast();
  const [form, setForm] = useState(emptyHostel);
  const [errors, setErrors] = useState({});
  const [serverError, setServerError] = useState('');
  const [saving, setSaving] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setServerError('');
    const found = hostelFormErrors(form);
    setErrors(found);
    if (Object.keys(found).length > 0) return;

    setSaving(true);
    try {
      await api.post('/hostel', form);
      await refreshMe();
      toast.success(t('auth.createHostel.created'));
      navigate('/dashboard', { replace: true });
    } catch (err) {
      setServerError(getErrorMessage(err));
      setSaving(false);
    }
  }

  async function handleLogout() {
    await logout();
    navigate('/login', { replace: true });
  }

  return (
    <AuthLayout
      title={t('auth.createHostel.title')}
      subtitle={t('auth.createHostel.subtitle', { name: profile?.full_name || '' })}
    >
      <Alert>{serverError}</Alert>
      <form className="form" onSubmit={handleSubmit} noValidate>
        <HostelFields form={form} setForm={setForm} errors={errors} />
        <Button type="submit" icon={Building2} block loading={saving}>
          {t('auth.createHostel.submit')}
        </Button>
      </form>
      <p className="auth-footer">
        <Button variant="ghost" icon={LogOut} onClick={handleLogout}>
          {t('sidebar.logout')}
        </Button>
      </p>
    </AuthLayout>
  );
}

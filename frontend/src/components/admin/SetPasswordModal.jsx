// Superadmin: set a new login password for an account.
// onSaved(message) gets a translated success message for the toast.
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import api, { getErrorMessage } from '../../api/axios';
import { passwordError } from '../../utils/auth';
import PasswordInput from '../PasswordInput.jsx';
import Alert from '../ui/Alert.jsx';
import Button from '../ui/Button.jsx';
import Field from '../ui/Field.jsx';
import Modal from '../ui/Modal.jsx';

export default function SetPasswordModal({ owner, onSaved, onClose }) {
  const { t } = useTranslation();
  const [password, setPassword] = useState('');
  const [fieldError, setFieldError] = useState('');
  const [serverError, setServerError] = useState('');
  const [saving, setSaving] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setServerError('');
    const pw = passwordError(password);
    setFieldError(pw);
    if (pw) return;

    setSaving(true);
    try {
      await api.post(`/admin/owners/${owner.id}/password`, { password });
      onSaved(t('admin.toast.passwordSet', { name: owner.full_name }));
    } catch (err) {
      setServerError(getErrorMessage(err));
      setSaving(false);
    }
  }

  return (
    <Modal title={t('admin.password.title')} subtitle={owner.email} onClose={onClose} size="sm">
      <form className="form" onSubmit={handleSubmit} noValidate>
        <Alert>{serverError}</Alert>
        <p className="confirm-message">{t('admin.password.text', { name: owner.full_name })}</p>
        <Field label={t('auth.newPassword')} required error={fieldError} hint={t('auth.passwordHint')}>
          <PasswordInput
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder={t('auth.newPassword')}
            autoComplete="new-password"
            autoFocus
            invalid={Boolean(fieldError)}
          />
        </Field>
        <div className="form-actions">
          <Button variant="secondary" onClick={onClose}>
            {t('common.cancel')}
          </Button>
          <Button type="submit" loading={saving}>
            {t('admin.password.submit')}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

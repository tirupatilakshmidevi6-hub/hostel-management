// Superadmin: add an owner (name, phone, email, password, status) or edit name / phone / email.
// onSaved(message, owner) gets a translated success message for the toast.
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { CircleCheck, Hourglass } from 'lucide-react';
import api, { getErrorMessage } from '../../api/axios';
import { isValidEmail, passwordError } from '../../utils/auth';
import PasswordInput from '../PasswordInput.jsx';
import Alert from '../ui/Alert.jsx';
import Button from '../ui/Button.jsx';
import Field from '../ui/Field.jsx';
import Modal from '../ui/Modal.jsx';

const STATUS_CHOICES = [
  { value: 'approved', label: 'common.accountStatus.approved', icon: CircleCheck },
  { value: 'pending', label: 'common.accountStatus.pending', icon: Hourglass },
];

// owner = null -> create, owner object -> edit
export default function OwnerFormModal({ owner, onSaved, onClose }) {
  const { t } = useTranslation();
  const isEdit = Boolean(owner);
  const [form, setForm] = useState({
    full_name: owner?.full_name || '',
    phone: owner?.phone || '',
    email: owner?.email || '',
    password: '',
    status: 'approved',
  });
  const [errors, setErrors] = useState({});
  const [serverError, setServerError] = useState('');
  const [saving, setSaving] = useState(false);

  const setField = (field, value) => setForm((f) => ({ ...f, [field]: value }));

  function validate() {
    const next = {};
    if (!form.full_name.trim()) next.full_name = t('errors.FULL_NAME_REQUIRED');
    if (!/^\d{10}$/.test(form.phone.trim())) next.phone = t('errors.INVALID_PHONE');
    if (!isValidEmail(form.email)) next.email = t('errors.INVALID_EMAIL');
    if (!isEdit) {
      const pw = passwordError(form.password);
      if (pw) next.password = pw;
    }
    return next;
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setServerError('');
    const next = validate();
    setErrors(next);
    if (Object.keys(next).length) return;

    setSaving(true);
    try {
      const details = { full_name: form.full_name, phone: form.phone, email: form.email };
      const res = isEdit
        ? await api.put(`/admin/owners/${owner.id}`, details)
        : await api.post('/admin/owners', { ...details, password: form.password, status: form.status });
      const name = res.data.owner?.full_name || form.full_name.trim();
      onSaved(t(isEdit ? 'admin.toast.detailsUpdated' : 'admin.toast.ownerCreated', { name }), res.data.owner);
    } catch (err) {
      setServerError(getErrorMessage(err));
      setSaving(false);
    }
  }

  return (
    <Modal
      title={isEdit ? t('admin.ownerForm.editTitle') : t('admin.owners.add')}
      subtitle={isEdit ? owner.email : t('admin.ownerForm.addSubtitle')}
      onClose={onClose}
    >
      <form className="form" onSubmit={handleSubmit} noValidate>
        <Alert>{serverError}</Alert>
        <Field label={t('common.fullName')} required error={errors.full_name}>
          <input
            value={form.full_name}
            onChange={(e) => setField('full_name', e.target.value)}
            maxLength={100}
            autoFocus
            aria-invalid={Boolean(errors.full_name) || undefined}
          />
        </Field>
        <div className="form-grid">
          <Field label={t('common.phone')} required error={errors.phone}>
            <input
              value={form.phone}
              onChange={(e) => setField('phone', e.target.value)}
              maxLength={10}
              inputMode="numeric"
              placeholder={t('common.tenDigits')}
              aria-invalid={Boolean(errors.phone) || undefined}
            />
          </Field>
          <Field
            label={t('common.email')}
            required
            error={errors.email}
            hint={isEdit ? t('admin.ownerForm.emailHint') : undefined}
          >
            <input
              type="email"
              value={form.email}
              onChange={(e) => setField('email', e.target.value)}
              maxLength={100}
              autoComplete="off"
              aria-invalid={Boolean(errors.email) || undefined}
            />
          </Field>
        </div>

        {!isEdit && (
          <>
            <Field label={t('auth.password')} required error={errors.password} hint={t('auth.passwordHint')}>
              <PasswordInput
                value={form.password}
                onChange={(e) => setField('password', e.target.value)}
                autoComplete="new-password"
                invalid={Boolean(errors.password)}
              />
            </Field>
            <div className="field">
              <span className="field-label">{t('admin.ownerForm.status')}</span>
              <div className="choice-chips cols-2" role="radiogroup" aria-label={t('admin.ownerForm.status')}>
                {STATUS_CHOICES.map(({ value, label, icon: Icon }) => (
                  <button
                    key={value}
                    type="button"
                    role="radio"
                    aria-checked={form.status === value}
                    className={`choice-chip ${form.status === value ? 'active' : ''}`}
                    onClick={() => setField('status', value)}
                  >
                    <Icon size={16} aria-hidden="true" /> {t(label)}
                  </button>
                ))}
              </div>
            </div>
          </>
        )}

        <div className="form-actions">
          <Button variant="secondary" onClick={onClose}>
            {t('common.cancel')}
          </Button>
          <Button type="submit" loading={saving}>
            {isEdit ? t('common.saveChanges') : t('admin.owners.add')}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

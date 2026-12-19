// Superadmin: create a hostel for an owner who has none, or edit a hostel's details.
//   hostel  = null -> create (choose owner; ownerId pre-selects one)
//   hostel  = object -> edit
// onSaved(message, hostel) gets a translated success message for the toast.
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import api, { getErrorMessage } from '../../api/axios';
import HostelFields, { emptyHostel, hostelFormErrors } from '../HostelFields.jsx';
import Alert from '../ui/Alert.jsx';
import Button from '../ui/Button.jsx';
import Field from '../ui/Field.jsx';
import Modal from '../ui/Modal.jsx';

export default function HostelFormModal({ hostel, ownerId, onSaved, onClose }) {
  const { t } = useTranslation();
  const isEdit = Boolean(hostel);
  const [form, setForm] = useState(
    isEdit
      ? { name: hostel.name || '', address: hostel.address || '', city: hostel.city || '', phone: hostel.phone || '' }
      : emptyHostel
  );
  const [owner, setOwner] = useState(ownerId || '');
  const [owners, setOwners] = useState(null); // owners without a hostel (create only)
  const [errors, setErrors] = useState({});
  const [serverError, setServerError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (isEdit) return;
    api
      .get('/admin/owners')
      .then((res) => setOwners(res.data.filter((o) => o.role === 'owner' && !o.hostel_id)))
      .catch((err) => setServerError(getErrorMessage(err)));
  }, [isEdit]);

  async function handleSubmit(e) {
    e.preventDefault();
    setServerError('');
    const next = hostelFormErrors(form);
    if (!isEdit && !owner) next.owner = t('errors.OWNER_REQUIRED');
    setErrors(next);
    if (Object.keys(next).length) return;

    setSaving(true);
    try {
      const res = isEdit
        ? await api.put(`/admin/hostels/${hostel.id}`, form)
        : await api.post('/admin/hostels', { ...form, owner_id: owner });
      const name = res.data.hostel?.name || form.name.trim();
      onSaved(t(isEdit ? 'admin.toast.hostelUpdated' : 'admin.toast.hostelCreated', { name }), res.data.hostel);
    } catch (err) {
      setServerError(getErrorMessage(err));
      setSaving(false);
    }
  }

  const noOwners = !isEdit && owners && owners.length === 0;

  return (
    <Modal
      title={isEdit ? t('admin.hostelForm.editTitle') : t('admin.hostels.add')}
      subtitle={isEdit ? t('admin.manage.owner', { name: hostel.owner.full_name }) : t('admin.hostelForm.addSubtitle')}
      onClose={onClose}
    >
      <form className="form" onSubmit={handleSubmit} noValidate>
        <Alert>{serverError}</Alert>
        {noOwners && <Alert type="info">{t('admin.hostelForm.noOwners')}</Alert>}

        {!isEdit && (
          <Field label={t('admin.hostelForm.owner')} required error={errors.owner} hint={t('admin.hostelForm.ownerHint')}>
            <select
              value={owner}
              onChange={(e) => setOwner(e.target.value)}
              disabled={!owners || noOwners}
              aria-invalid={Boolean(errors.owner) || undefined}
            >
              <option value="">{owners ? t('admin.hostelForm.chooseOwner') : t('admin.hostelForm.loadingOwners')}</option>
              {(owners || []).map((o) => (
                <option key={o.id} value={o.id}>
                  {o.full_name} · {o.email}
                </option>
              ))}
            </select>
          </Field>
        )}

        <HostelFields form={form} setForm={setForm} errors={errors} />

        <div className="form-actions">
          <Button variant="secondary" onClick={onClose}>
            {t('common.cancel')}
          </Button>
          <Button type="submit" loading={saving} disabled={noOwners}>
            {isEdit ? t('common.saveChanges') : t('admin.hostelForm.create')}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

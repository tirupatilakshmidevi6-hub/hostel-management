// Add / edit room form in a modal. room = null / {} for a new room, or the room to edit.
// onSaved(message) gets a translated success message for the toast.
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import api, { getErrorMessage } from '../api/axios';
import Alert from './ui/Alert.jsx';
import Button from './ui/Button.jsx';
import Field from './ui/Field.jsx';
import Modal from './ui/Modal.jsx';

function validate(form, t) {
  const errors = {};
  if (!String(form.room_no).trim()) errors.room_no = t('errors.ROOM_NO_REQUIRED');
  if (form.floor !== '' && !Number.isInteger(Number(form.floor))) errors.floor = t('errors.INVALID_FLOOR');
  if (!Number.isInteger(Number(form.capacity)) || Number(form.capacity) <= 0) {
    errors.capacity = t('errors.INVALID_CAPACITY');
  }
  if (form.rent_per_bed === '' || Number(form.rent_per_bed) <= 0) errors.rent_per_bed = t('errors.INVALID_RENT');
  return errors;
}

export default function RoomFormModal({ room, onSaved, onClose }) {
  const { t } = useTranslation();
  const isEdit = Boolean(room?.id);
  const [form, setForm] = useState({
    room_no: room?.room_no ?? '',
    floor: room?.floor ?? '',
    capacity: room?.capacity ?? '',
    rent_per_bed: room?.rent_per_bed ?? '',
  });
  const [errors, setErrors] = useState({});
  const [serverError, setServerError] = useState('');
  const [saving, setSaving] = useState(false);

  const setField = (field, value) => setForm((f) => ({ ...f, [field]: value }));

  async function handleSave(e) {
    e.preventDefault();
    setServerError('');
    const found = validate(form, t);
    setErrors(found);
    if (Object.keys(found).length > 0) return;

    setSaving(true);
    try {
      if (isEdit) await api.put(`/rooms/${room.id}`, form);
      else await api.post('/rooms', form);
      onSaved(t(isEdit ? 'rooms.toast.updated' : 'rooms.toast.added', { room: String(form.room_no).trim() }));
    } catch (err) {
      setServerError(getErrorMessage(err));
      setSaving(false);
    }
  }

  return (
    <Modal title={isEdit ? t('rooms.form.editTitle', { room: room.room_no }) : t('rooms.add')} onClose={onClose}>
      <form onSubmit={handleSave} className="form" noValidate>
        <Alert>{serverError}</Alert>
        <div className="form-grid">
          <Field label={t('rooms.form.roomNo')} required error={errors.room_no}>
            <input
              value={form.room_no}
              onChange={(e) => setField('room_no', e.target.value)}
              maxLength={20}
              autoFocus
              aria-invalid={Boolean(errors.room_no) || undefined}
            />
          </Field>
          <Field label={t('rooms.form.floor')} error={errors.floor}>
            <input
              type="number"
              value={form.floor}
              onChange={(e) => setField('floor', e.target.value)}
              aria-invalid={Boolean(errors.floor) || undefined}
            />
          </Field>
          <Field label={t('rooms.form.sharing')} required error={errors.capacity}>
            <input
              type="number"
              min="1"
              inputMode="numeric"
              value={form.capacity}
              onChange={(e) => setField('capacity', e.target.value)}
              aria-invalid={Boolean(errors.capacity) || undefined}
            />
          </Field>
          <Field label={t('rooms.form.rentPerBed')} required error={errors.rent_per_bed}>
            <input
              type="number"
              min="1"
              step="0.01"
              inputMode="decimal"
              value={form.rent_per_bed}
              onChange={(e) => setField('rent_per_bed', e.target.value)}
              aria-invalid={Boolean(errors.rent_per_bed) || undefined}
            />
          </Field>
        </div>
        <div className="form-actions">
          <Button variant="secondary" onClick={onClose}>
            {t('common.cancel')}
          </Button>
          <Button type="submit" loading={saving}>
            {isEdit ? t('common.saveChanges') : t('rooms.add')}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

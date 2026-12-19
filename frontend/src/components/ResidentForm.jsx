// Add / edit resident form, shown in a Modal.
// Picking a room fills monthly rent from the room's rent per bed (the owner can change it).
// defaults: starting values for a NEW resident, e.g. { room_id, monthly_rent } from Room Details.
// onSaved(message) gets a translated success message for the toast.
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import api, { getErrorMessage } from '../api/axios';
import Alert from './ui/Alert.jsx';
import Button from './ui/Button.jsx';
import Field from './ui/Field.jsx';
import Modal from './ui/Modal.jsx';
import { todayISO } from '../utils/format';

const isPhone = (v) => /^\d{10}$/.test(String(v).trim());
const isEmail = (v) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(v).trim());

function validate(form, t) {
  const errors = {};
  if (!form.name.trim()) errors.name = t('errors.NAME_REQUIRED');
  if (!form.phone.trim()) errors.phone = t('errors.PHONE_REQUIRED');
  else if (!isPhone(form.phone)) errors.phone = t('errors.INVALID_PHONE');
  if (form.email.trim() && !isEmail(form.email)) errors.email = t('errors.INVALID_EMAIL');
  if (form.emergency_contact.trim() && !isPhone(form.emergency_contact)) {
    errors.emergency_contact = t('errors.INVALID_EMERGENCY_CONTACT');
  }
  if (!form.room_id) errors.room_id = t('residents.form.chooseRoom');
  if (!form.join_date) errors.join_date = t('errors.JOIN_DATE_REQUIRED');
  if (form.monthly_rent === '' || Number(form.monthly_rent) <= 0) errors.monthly_rent = t('errors.INVALID_MONTHLY_RENT');
  if (form.deposit !== '' && Number(form.deposit) < 0) errors.deposit = t('errors.INVALID_DEPOSIT');
  return errors;
}

function initialForm(resident, defaults) {
  if (resident?.id) {
    return {
      name: resident.name,
      phone: resident.phone,
      email: resident.email || '',
      emergency_contact: resident.emergency_contact || '',
      room_id: resident.room_id ? String(resident.room_id) : '',
      join_date: resident.join_date,
      monthly_rent: resident.monthly_rent,
      deposit: resident.deposit ?? '',
    };
  }
  return {
    name: '',
    phone: '',
    email: '',
    emergency_contact: '',
    room_id: defaults?.room_id ? String(defaults.room_id) : '',
    join_date: todayISO(),
    monthly_rent: defaults?.monthly_rent ?? '',
    deposit: '',
  };
}

export default function ResidentForm({ resident, defaults, onSaved, onClose }) {
  const { t } = useTranslation();
  const isEdit = Boolean(resident?.id);
  const [rooms, setRooms] = useState([]);
  const [form, setForm] = useState(() => initialForm(resident, defaults));
  const [errors, setErrors] = useState({});
  const [serverError, setServerError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    api
      .get('/rooms')
      .then((res) => setRooms(res.data.rooms))
      .catch((err) => setServerError(getErrorMessage(err)));
  }, []);

  const setField = (field, value) => setForm((f) => ({ ...f, [field]: value }));

  function handleRoomChange(roomId) {
    const room = rooms.find((r) => String(r.id) === roomId);
    setForm((f) => ({ ...f, room_id: roomId, monthly_rent: room ? room.rent_per_bed : f.monthly_rent }));
  }

  // A room can be picked if it has a free bed, or if it is this resident's current room.
  const isCurrentRoom = (room) => isEdit && room.id === resident.room_id;
  const roomLabel = (room) => {
    if (isCurrentRoom(room)) return t('residents.form.roomCurrent', { room: room.room_no });
    if (room.empty === 0) return t('residents.form.roomFull', { room: room.room_no });
    return t('residents.form.roomFree', { room: room.room_no, count: room.empty });
  };

  async function handleSubmit(e) {
    e.preventDefault();
    setServerError('');
    const found = validate(form, t);
    setErrors(found);
    if (Object.keys(found).length > 0) return;

    setSaving(true);
    try {
      if (isEdit) await api.put(`/residents/${resident.id}`, form);
      else await api.post('/residents', form);
      onSaved(t(isEdit ? 'residents.toast.updated' : 'residents.toast.added', { name: form.name.trim() }));
    } catch (err) {
      setServerError(getErrorMessage(err));
      setSaving(false);
    }
  }

  const invalid = (field) => Boolean(errors[field]) || undefined;

  return (
    <Modal
      title={isEdit ? t('residents.form.editTitle', { name: resident.name }) : t('residents.add')}
      onClose={onClose}
      size="lg"
    >
      <form onSubmit={handleSubmit} className="form" noValidate>
        <Alert>{serverError}</Alert>

        <fieldset className="form-section">
          <legend>{t('residents.form.personal')}</legend>
          <div className="form-grid">
            <Field label={t('residents.form.name')} required error={errors.name}>
              <input
                value={form.name}
                onChange={(e) => setField('name', e.target.value)}
                maxLength={100}
                autoComplete="off"
                aria-invalid={invalid('name')}
              />
            </Field>
            <Field label={t('common.phone')} required error={errors.phone}>
              <input
                value={form.phone}
                onChange={(e) => setField('phone', e.target.value)}
                maxLength={10}
                inputMode="numeric"
                placeholder={t('common.tenDigits')}
                aria-invalid={invalid('phone')}
              />
            </Field>
            <Field label={t('common.email')} error={errors.email}>
              <input
                type="email"
                value={form.email}
                onChange={(e) => setField('email', e.target.value)}
                maxLength={100}
                placeholder={t('common.optional')}
                aria-invalid={invalid('email')}
              />
            </Field>
            <Field label={t('residents.form.emergency')} error={errors.emergency_contact}>
              <input
                value={form.emergency_contact}
                onChange={(e) => setField('emergency_contact', e.target.value)}
                maxLength={10}
                inputMode="numeric"
                placeholder={t('residents.form.emergencyPlaceholder')}
                aria-invalid={invalid('emergency_contact')}
              />
            </Field>
          </div>
        </fieldset>

        <fieldset className="form-section">
          <legend>{t('residents.form.stay')}</legend>
          <div className="form-grid">
            <Field label={t('residents.form.room')} required error={errors.room_id}>
              <select value={form.room_id} onChange={(e) => handleRoomChange(e.target.value)} aria-invalid={invalid('room_id')}>
                <option value="">{t('residents.form.selectRoom')}</option>
                {rooms.map((room) => (
                  <option key={room.id} value={room.id} disabled={!isCurrentRoom(room) && room.empty === 0}>
                    {roomLabel(room)}
                  </option>
                ))}
              </select>
            </Field>
            <Field label={t('residents.form.joinDate')} required error={errors.join_date}>
              <input
                type="date"
                value={form.join_date}
                onChange={(e) => setField('join_date', e.target.value)}
                aria-invalid={invalid('join_date')}
              />
            </Field>
            <Field
              label={t('residents.form.monthlyRent')}
              required
              error={errors.monthly_rent}
              hint={t('residents.form.monthlyRentHint')}
            >
              <input
                type="number"
                min="1"
                step="0.01"
                inputMode="decimal"
                value={form.monthly_rent}
                onChange={(e) => setField('monthly_rent', e.target.value)}
                aria-invalid={invalid('monthly_rent')}
              />
            </Field>
            <Field label={t('residents.form.deposit')} error={errors.deposit}>
              <input
                type="number"
                min="0"
                step="0.01"
                inputMode="decimal"
                value={form.deposit}
                onChange={(e) => setField('deposit', e.target.value)}
                placeholder="0"
                aria-invalid={invalid('deposit')}
              />
            </Field>
          </div>
        </fieldset>

        <div className="form-actions">
          <Button variant="secondary" onClick={onClose}>
            {t('common.cancel')}
          </Button>
          <Button type="submit" loading={saving}>
            {isEdit ? t('common.saveChanges') : t('residents.add')}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

// "Moved out" modal: asks for the leave date (Residents page and Resident Profile).
// onSaved(message) gets a translated success message for the toast.
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { UserMinus } from 'lucide-react';
import api, { getErrorMessage } from '../api/axios';
import Alert from './ui/Alert.jsx';
import Button from './ui/Button.jsx';
import Field from './ui/Field.jsx';
import Modal from './ui/Modal.jsx';
import { todayISO } from '../utils/format';

export default function LeaveModal({ resident, onSaved, onClose }) {
  const { t } = useTranslation();
  const [leaveDate, setLeaveDate] = useState(todayISO());
  const [error, setError] = useState('');
  const [serverError, setServerError] = useState('');
  const [saving, setSaving] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setServerError('');
    if (!leaveDate) {
      setError(t('residents.leave.dateRequired'));
      return;
    }
    setError('');
    setSaving(true);
    try {
      await api.patch(`/residents/${resident.id}/leave`, { leave_date: leaveDate });
      onSaved(t('residents.leave.saved', { name: resident.name }));
    } catch (err) {
      setServerError(getErrorMessage(err));
      setSaving(false);
    }
  }

  return (
    <Modal title={t('residents.leave.title', { name: resident.name })} onClose={onClose}>
      <form onSubmit={handleSubmit} className="form" noValidate>
        <Alert>{serverError}</Alert>
        <p className="muted">{t('residents.leave.text', { room: resident.room_no || '-' })}</p>
        <Field label={t('residents.leave.date')} required error={error}>
          <input
            type="date"
            value={leaveDate}
            onChange={(e) => setLeaveDate(e.target.value)}
            aria-invalid={Boolean(error) || undefined}
          />
        </Field>
        <div className="form-actions">
          <Button variant="secondary" onClick={onClose}>
            {t('common.cancel')}
          </Button>
          <Button type="submit" variant="danger" icon={UserMinus} loading={saving}>
            {t('residents.leave.confirm')}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

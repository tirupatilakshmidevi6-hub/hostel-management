// Hostel name / address / city / phone inputs (used by Create Hostel, Profile and the superadmin hostel form).
import { useTranslation } from 'react-i18next';
import i18n from '../i18n';
import Field from './ui/Field.jsx';

export const emptyHostel = { name: '', address: '', city: '', phone: '' };

// Returns { field: message } for invalid fields ({} when valid).
export function hostelFormErrors(form) {
  const errors = {};
  if (!form.name.trim()) errors.name = i18n.t('errors.HOSTEL_NAME_REQUIRED');
  if (form.phone && !/^\d{10}$/.test(form.phone.trim())) errors.phone = i18n.t('errors.INVALID_PHONE');
  return errors;
}

export default function HostelFields({ form, setForm, errors = {} }) {
  const { t } = useTranslation();
  const setField = (field, value) => setForm((f) => ({ ...f, [field]: value }));
  return (
    <>
      <Field label={t('common.hostel.name')} required error={errors.name}>
        <input
          value={form.name}
          onChange={(e) => setField('name', e.target.value)}
          maxLength={100}
          aria-invalid={Boolean(errors.name) || undefined}
        />
      </Field>
      <Field label={t('common.hostel.address')}>
        <textarea rows={2} value={form.address} onChange={(e) => setField('address', e.target.value)} />
      </Field>
      <div className="form-grid">
        <Field label={t('common.hostel.city')}>
          <input value={form.city} onChange={(e) => setField('city', e.target.value)} maxLength={50} />
        </Field>
        <Field label={t('common.hostel.phone')} error={errors.phone}>
          <input
            value={form.phone}
            onChange={(e) => setField('phone', e.target.value)}
            maxLength={10}
            inputMode="numeric"
            placeholder={t('common.tenDigits')}
            aria-invalid={Boolean(errors.phone) || undefined}
          />
        </Field>
      </div>
    </>
  );
}

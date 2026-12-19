// Record payment = ADD money received now (one receipt). Used on Dashboard, Payments,
// Room Details and Resident Profile.
//   payment = { id, month, amount_due, amount_paid }
// Shows due / already paid / balance. The amount cannot be more than the balance.
// The receipt number is filled in with the next number; the owner may change it
// (printed receipt book). After saving, the receipt opens (Share / Download / Print).
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Banknote, Landmark, Smartphone } from 'lucide-react';
import api, { getErrorMessage } from '../api/axios';
import { useHostel } from '../context/HostelContext.jsx';
import Alert from './ui/Alert.jsx';
import Button from './ui/Button.jsx';
import Field from './ui/Field.jsx';
import Modal from './ui/Modal.jsx';
import { useToast } from './ui/Toast.jsx';
import { formatINR, formatMonth, todayISO } from '../utils/format';

const MODES = [
  { value: 'cash', icon: Banknote },
  { value: 'upi', icon: Smartphone },
  { value: 'bank', icon: Landmark },
];

const round2 = (n) => Math.round(Number(n) * 100) / 100;

export default function RecordPaymentModal({ payment, residentName, roomNo, onSaved, onClose }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { path } = useHostel();
  const toast = useToast();
  const balance = round2(payment.amount_due - payment.amount_paid);

  const [form, setForm] = useState({
    amount: balance > 0 ? String(balance) : '',
    receipt_no: '',
    paid_date: todayISO(),
    mode: 'cash',
    reference: '',
    note: '',
  });
  const [errors, setErrors] = useState({});
  const [serverError, setServerError] = useState('');
  const [saving, setSaving] = useState(false);

  // Suggested receipt number
  useEffect(() => {
    let active = true;
    api
      .get('/receipts/next-number')
      .then((res) => {
        if (active) setForm((f) => (f.receipt_no ? f : { ...f, receipt_no: res.data.receipt_no }));
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const setField = (field, value) => setForm((f) => ({ ...f, [field]: value }));
  const needsReference = form.mode === 'upi' || form.mode === 'bank';

  async function handleSubmit(e) {
    e.preventDefault();
    setServerError('');
    const amount = Number(form.amount);
    const found = {};
    if (form.amount === '' || isNaN(amount) || amount <= 0) found.amount = t('payments.record.amountInvalid');
    else if (round2(amount) > balance) found.amount = t('errors.AMOUNT_MORE_THAN_BALANCE', { amount: formatINR(balance) });
    if (!form.paid_date) found.paid_date = t('payments.record.dateRequired');
    setErrors(found);
    if (Object.keys(found).length > 0) return;

    setSaving(true);
    try {
      const res = await api.post(`/payments/${payment.id}/receipts`, {
        amount: round2(amount),
        receipt_no: form.receipt_no.trim(),
        paid_date: form.paid_date,
        mode: form.mode,
        reference: needsReference ? form.reference.trim() : '',
        note: form.note.trim(),
      });
      const { receipt } = res.data;
      toast.success(t('payments.record.saved', { number: receipt.receipt_no, name: residentName }));
      onSaved?.();
      navigate(path(`/receipts/${receipt.id}`));
    } catch (err) {
      const code = err?.response?.data?.code;
      const message = getErrorMessage(err);
      if (code === 'RECEIPT_NO_EXISTS') setErrors({ receipt_no: message });
      else if (code === 'AMOUNT_MORE_THAN_BALANCE') setErrors({ amount: message });
      else setServerError(message);
      setSaving(false);
    }
  }

  const subtitle = roomNo ? t('payments.record.subtitle', { name: residentName, room: roomNo }) : residentName;

  return (
    <Modal title={t('common.actions.recordPayment')} subtitle={subtitle} onClose={onClose}>
      <form onSubmit={handleSubmit} className="form" noValidate>
        <Alert>{serverError}</Alert>

        <div className="pay-due-box">
          <div className="mini-label">{formatMonth(payment.month)}</div>
          <div className="money-row">
            <div>
              <div className="mini-label">{t('common.money.due')}</div>
              <div className="strong">{formatINR(payment.amount_due)}</div>
            </div>
            <div>
              <div className="mini-label">{t('payments.record.alreadyPaid')}</div>
              <div className="strong text-success">{formatINR(payment.amount_paid)}</div>
            </div>
            <div>
              <div className="mini-label">{t('common.money.balance')}</div>
              <div className="strong text-danger">{formatINR(balance)}</div>
            </div>
          </div>
        </div>

        {balance <= 0 ? (
          <Alert type="success">{t('payments.record.fullyPaid')}</Alert>
        ) : (
          <>
            <Field label={t('payments.record.amountNow')} required error={errors.amount}>
              <div className="input-with-action">
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  inputMode="decimal"
                  value={form.amount}
                  onChange={(e) => setField('amount', e.target.value)}
                  aria-invalid={Boolean(errors.amount) || undefined}
                />
                <Button variant="secondary" size="sm" onClick={() => setField('amount', String(balance))}>
                  {t('payments.record.fullBalance')}
                </Button>
              </div>
            </Field>

            <Field label={t('payments.record.receiptNo')} error={errors.receipt_no} hint={t('payments.record.receiptNoHint')}>
              <input
                value={form.receipt_no}
                onChange={(e) => setField('receipt_no', e.target.value.toUpperCase())}
                maxLength={30}
                autoCapitalize="characters"
                aria-invalid={Boolean(errors.receipt_no) || undefined}
              />
            </Field>

            <Field label={t('payments.record.paidOn')} required error={errors.paid_date}>
              <input
                type="date"
                value={form.paid_date}
                onChange={(e) => setField('paid_date', e.target.value)}
                aria-invalid={Boolean(errors.paid_date) || undefined}
              />
            </Field>

            <div className="field">
              <span className="field-label">{t('payments.record.mode')}</span>
              <div className="choice-chips" role="radiogroup" aria-label={t('payments.record.mode')}>
                {MODES.map(({ value, icon: Icon }) => (
                  <button
                    key={value}
                    type="button"
                    role="radio"
                    aria-checked={form.mode === value}
                    className={`choice-chip ${form.mode === value ? 'active' : ''}`}
                    onClick={() => setField('mode', value)}
                  >
                    <Icon size={18} aria-hidden="true" />
                    {t(`common.modes.${value}`)}
                  </button>
                ))}
              </div>
            </div>

            {needsReference && (
              <Field label={t('payments.record.reference')}>
                <input
                  value={form.reference}
                  onChange={(e) => setField('reference', e.target.value)}
                  maxLength={50}
                  placeholder={t('common.optional')}
                />
              </Field>
            )}

            <Field label={t('payments.record.note')}>
              <input
                value={form.note}
                onChange={(e) => setField('note', e.target.value)}
                maxLength={255}
                placeholder={t('common.optional')}
              />
            </Field>
          </>
        )}

        <div className="form-actions">
          <Button variant="secondary" onClick={onClose}>
            {t('common.cancel')}
          </Button>
          {balance > 0 && (
            <Button type="submit" loading={saving}>
              {t('payments.record.save')}
            </Button>
          )}
        </div>
      </form>
    </Modal>
  );
}

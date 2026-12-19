// Cancel a receipt (for mistakes). A reason is required. Nothing is deleted: the receipt stays,
// crossed out, and is no longer counted in the totals.
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Ban } from 'lucide-react';
import api, { getErrorMessage } from '../api/axios';
import Alert from './ui/Alert.jsx';
import Button from './ui/Button.jsx';
import Field from './ui/Field.jsx';
import Modal from './ui/Modal.jsx';
import { formatINR } from '../utils/format';

export default function CancelReceiptModal({ receipt, onDone, onClose }) {
  const { t } = useTranslation();
  const [reason, setReason] = useState('');
  const [fieldError, setFieldError] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    if (!reason.trim()) {
      setFieldError(t('receipts.cancel.reasonRequired'));
      return;
    }
    setFieldError('');
    setBusy(true);
    try {
      await api.patch(`/receipts/${receipt.id}/cancel`, { reason: reason.trim() });
      onDone(t('receipts.cancel.done', { number: receipt.receipt_no }));
    } catch (err) {
      setError(getErrorMessage(err));
      setBusy(false);
    }
  }

  return (
    <Modal title={t('receipts.cancel.title', { number: receipt.receipt_no })} onClose={busy ? () => {} : onClose} size="sm">
      <form className="form" onSubmit={handleSubmit} noValidate>
        <Alert>{error}</Alert>
        <div className="confirm-message danger">
          {t('receipts.cancel.text', { amount: formatINR(receipt.amount) })}
        </div>
        <Field label={t('receipts.cancel.reason')} required error={fieldError}>
          <input
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            maxLength={255}
            placeholder={t('receipts.cancel.reasonPlaceholder')}
            aria-invalid={Boolean(fieldError) || undefined}
            autoFocus
          />
        </Field>
        <div className="form-actions">
          <Button variant="secondary" onClick={onClose} disabled={busy}>
            {t('receipts.cancel.keep')}
          </Button>
          <Button type="submit" variant="danger" icon={Ban} loading={busy}>
            {t('receipts.cancel.action')}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

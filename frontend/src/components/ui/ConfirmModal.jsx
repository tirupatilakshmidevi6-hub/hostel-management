// Confirmation dialog for risky actions.
//   message      - what will happen (text or JSX)
//   confirmText  - optional: the user must type this exactly (e.g. hostel name) to enable the button
//   onConfirm    - async function; errors are shown inside the dialog
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { getErrorMessage } from '../../api/axios';
import Alert from './Alert.jsx';
import Button from './Button.jsx';
import Field from './Field.jsx';
import Modal from './Modal.jsx';

export default function ConfirmModal({
  title,
  message,
  confirmLabel,
  danger = false,
  confirmText,
  confirmTextLabel,
  onConfirm,
  onClose,
}) {
  const { t } = useTranslation();
  const [typed, setTyped] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const typedOk = !confirmText || typed.trim() === confirmText;

  async function handleSubmit(e) {
    e.preventDefault();
    if (!typedOk) return;
    setBusy(true);
    setError('');
    try {
      await onConfirm();
    } catch (err) {
      setError(getErrorMessage(err));
      setBusy(false);
    }
  }

  return (
    <Modal title={title} onClose={busy ? () => {} : onClose} size="sm">
      <form className="form" onSubmit={handleSubmit} noValidate>
        <Alert>{error}</Alert>
        <div className={danger ? 'confirm-message danger' : 'confirm-message'}>{message}</div>
        {confirmText && (
          <Field label={confirmTextLabel || t('common.typeToConfirm', { text: confirmText })}>
            <input
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              autoComplete="off"
              autoCapitalize="off"
              spellCheck={false}
              placeholder={confirmText}
              autoFocus
            />
          </Field>
        )}
        <div className="form-actions">
          <Button variant="secondary" onClick={onClose} disabled={busy}>
            {t('common.cancel')}
          </Button>
          <Button type="submit" variant={danger ? 'danger' : 'primary'} loading={busy} disabled={!typedOk}>
            {confirmLabel || t('common.confirm')}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

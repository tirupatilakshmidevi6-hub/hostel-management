// List of receipts (payment details sheet). Tap a receipt to open it.
// Cancelled receipts are crossed out with a grey "Cancelled" badge.
// onCancel (optional) adds a three-dot menu with "Cancel receipt" on valid receipts.
import { useTranslation } from 'react-i18next';
import { Ban, ChevronRight, ReceiptText } from 'lucide-react';
import Badge from './ui/Badge.jsx';
import CardMenu from './ui/CardMenu.jsx';
import { formatINR, formatShortDate } from '../utils/format';

export default function ReceiptList({ receipts, onOpen, onCancel }) {
  const { t } = useTranslation();
  if (!receipts || receipts.length === 0) {
    return <p className="muted small">{t('receipts.none')}</p>;
  }

  return (
    <ul className="receipt-list">
      {receipts.map((r) => {
        const cancelled = r.status === 'cancelled';
        return (
          <li key={r.id} className={`receipt-row ${cancelled ? 'cancelled' : ''}`}>
            <button type="button" className="receipt-row-main" onClick={() => onOpen(r)}>
              <span className="receipt-row-icon">
                <ReceiptText size={18} aria-hidden="true" />
              </span>
              <span className="receipt-row-text">
                <span className="receipt-row-no">{r.receipt_no}</span>
                <span className="receipt-row-meta">
                  {formatShortDate(r.paid_date)} · {t(`common.modes.${r.mode}`)}
                </span>
              </span>
              <span className="receipt-row-amount">{formatINR(r.amount)}</span>
              {cancelled && <Badge tone="neutral">{t('receipts.cancelled')}</Badge>}
              <ChevronRight size={16} className="receipt-row-chevron" aria-hidden="true" />
            </button>
            {onCancel && !cancelled && (
              <CardMenu
                label={t('receipts.actionsFor', { number: r.receipt_no })}
                items={[{ label: t('receipts.cancel.action'), icon: Ban, danger: true, onClick: () => onCancel(r) }]}
              />
            )}
          </li>
        );
      })}
    </ul>
  );
}

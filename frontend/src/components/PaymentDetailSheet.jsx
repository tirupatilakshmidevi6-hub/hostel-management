// Payment details (bottom sheet on phones, dialog on larger screens):
// month, due, paid, balance, last date, mode, note, all receipts of the month (open / cancel)
// and this resident's last 6 months.
//   payment = one row from GET /api/payments (with resident_name, room_no, receipts)
import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { UserRound, Wallet } from 'lucide-react';
import api from '../api/axios';
import { useHostel } from '../context/HostelContext.jsx';
import CancelReceiptModal from './CancelReceiptModal.jsx';
import ReceiptList from './ReceiptList.jsx';
import Button from './ui/Button.jsx';
import Modal from './ui/Modal.jsx';
import { StatusBadge } from './ui/Badge.jsx';
import { Skeleton } from './ui/Skeleton.jsx';
import { formatDate, formatINR, formatMonth } from '../utils/format';

const HISTORY_MONTHS = 6;

export default function PaymentDetailSheet({ payment, onClose, onRecord, onChanged }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { path } = useHostel();
  const [history, setHistory] = useState(null);
  const [cancelling, setCancelling] = useState(null);
  const balance = Math.max(payment.amount_due - payment.amount_paid, 0);

  // Resident's payment history (reloaded after a receipt is cancelled)
  useEffect(() => {
    let active = true;
    api
      .get(`/residents/${payment.resident_id}`)
      .then((res) => {
        if (active) setHistory(res.data.payments.slice(0, HISTORY_MONTHS));
      })
      .catch(() => {
        if (active) setHistory([]);
      });
    return () => {
      active = false;
    };
  }, [payment.resident_id, payment.amount_paid]);

  const details = [
    [t('payments.detail.month'), formatMonth(payment.month)],
    [t('common.money.due'), formatINR(payment.amount_due)],
    [t('common.money.paid'), formatINR(payment.amount_paid), 'text-success'],
    [t('common.money.balance'), formatINR(balance), balance > 0 ? 'text-danger' : ''],
    [t('payments.detail.lastPaid'), formatDate(payment.paid_date)],
    [t('payments.record.mode'), payment.mode ? t(`common.modes.${payment.mode}`) : '-'],
  ];
  if (payment.note) details.push([t('payments.record.note'), payment.note]);

  return (
    <>
      <Modal
        title={payment.resident_name}
        subtitle={payment.room_no ? t('common.roomNo', { room: payment.room_no }) : t('residents.noRoom')}
        onClose={onClose}
      >
        <div className="stack gap-16">
          <div className="row between gap-8 wrap">
            <StatusBadge status={payment.status} />
            <Link className="text-link inline-icon-link" to={path(`/residents/${payment.resident_id}`)}>
              <UserRound size={16} aria-hidden="true" /> {t('roomDetail.viewProfile')}
            </Link>
          </div>

          <dl className="detail-grid">
            {details.map(([label, value, tone]) => (
              <div key={label}>
                <dt className="mini-label">{label}</dt>
                <dd className={`strong ${tone || ''}`}>{value}</dd>
              </div>
            ))}
          </dl>

          {balance > 0 && (
            <Button icon={Wallet} block onClick={onRecord}>
              {t('common.actions.recordPayment')}
            </Button>
          )}

          <section className="stack gap-8">
            <h4 className="sheet-section-title">{t('payments.detail.receipts')}</h4>
            <ReceiptList
              receipts={payment.receipts}
              onOpen={(r) => navigate(path(`/receipts/${r.id}`))}
              onCancel={setCancelling}
            />
          </section>

          <section className="stack gap-8">
            <h4 className="sheet-section-title">{t('payments.detail.history')}</h4>
            {!history ? (
              <Skeleton height={60} />
            ) : history.length === 0 ? (
              <p className="muted small">{t('residentProfile.noPayments.title')}</p>
            ) : (
              <ul className="history-list">
                {history.map((h) => {
                  const valid = (h.receipts || []).filter((r) => r.status === 'valid');
                  return (
                    <li key={h.id} className="history-row">
                      <div className="min-0">
                        <div className="strong">{formatMonth(h.month)}</div>
                        <div className="small muted">
                          {formatINR(h.amount_paid)} / {formatINR(h.amount_due)}
                          {valid.length > 0 && ` · ${valid.map((r) => r.receipt_no).join(', ')}`}
                        </div>
                      </div>
                      <StatusBadge status={h.status} />
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </div>
      </Modal>

      {cancelling && (
        <CancelReceiptModal
          receipt={cancelling}
          onClose={() => setCancelling(null)}
          onDone={(text) => {
            setCancelling(null);
            onChanged(text);
          }}
        />
      )}
    </>
  );
}

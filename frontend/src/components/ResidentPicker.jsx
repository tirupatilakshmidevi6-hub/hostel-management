// "Record payment" from the dashboard: pick a resident who still owes rent for the month
// (searchable), then the normal Record payment modal opens.
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { CircleCheck, WalletCards } from 'lucide-react';
import api, { getErrorMessage } from '../api/axios';
import Alert from './ui/Alert.jsx';
import Avatar from './ui/Avatar.jsx';
import Modal from './ui/Modal.jsx';
import SearchInput from './ui/SearchInput.jsx';
import { StatusBadge } from './ui/Badge.jsx';
import { Skeleton } from './ui/Skeleton.jsx';
import { formatINR, formatMonth } from '../utils/format';

export default function ResidentPicker({ month, onPick, onClose }) {
  const { t } = useTranslation();
  const [payments, setPayments] = useState(null);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');

  useEffect(() => {
    api
      .get('/payments', { params: { month } })
      .then((res) => setPayments(res.data.payments))
      .catch((err) => setError(getErrorMessage(err)));
  }, [month]);

  const owing = (payments || [])
    .filter((p) => p.status !== 'paid')
    .sort((a, b) => a.resident_name.localeCompare(b.resident_name));
  const term = search.trim().toLowerCase();
  const visible = owing.filter(
    (p) => !term || p.resident_name.toLowerCase().includes(term) || (p.room_no || '').toLowerCase().includes(term)
  );

  let body;
  if (error) body = <Alert>{error}</Alert>;
  else if (!payments) body = <Skeleton height={120} />;
  else if (payments.length === 0) {
    body = (
      <div className="picker-empty">
        <WalletCards size={28} aria-hidden="true" />
        <p>{t('collection.notGenerated', { month: formatMonth(month) })}</p>
      </div>
    );
  } else if (owing.length === 0) {
    body = (
      <div className="picker-empty">
        <CircleCheck size={28} aria-hidden="true" />
        <p>{t('payments.empty.due', { month: formatMonth(month) })}</p>
      </div>
    );
  } else {
    body = (
      <>
        <SearchInput value={search} onChange={setSearch} placeholder={t('payments.search')} />
        {visible.length === 0 ? (
          <p className="muted small">{t('payments.noMatch')}</p>
        ) : (
          <ul className="picker-list">
            {visible.map((p) => (
              <li key={p.id}>
                <button type="button" className="picker-row" onClick={() => onPick(p)}>
                  <Avatar name={p.resident_name} size="sm" />
                  <span className="picker-text">
                    <span className="strong">{p.resident_name}</span>
                    <span className="small muted">
                      {p.room_no ? t('common.roomNo', { room: p.room_no }) : t('residents.noRoom')}
                    </span>
                  </span>
                  <span className="picker-amount">
                    <span className="strong text-danger">{formatINR(p.amount_due - p.amount_paid)}</span>
                    <StatusBadge status={p.status} />
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </>
    );
  }

  return (
    <Modal title={t('common.actions.recordPayment')} subtitle={t('dashboard.picker.subtitle')} onClose={onClose}>
      <div className="stack gap-12">{body}</div>
    </Modal>
  );
}

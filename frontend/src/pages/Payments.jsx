// Payments for one month.
//   Sticky top: month picker + search (name, room or receipt number)
//   Collection summary card, tabs with counts: Rent due | Partial | Paid | All (default: Rent due)
//   Payment cards (coloured left border); tap a card -> details sheet with receipts and history.
//   Rent not generated -> big empty state with "Generate rent".
//   Generated -> "Generate for new residents" in the three-dot menu at the top.
// ?month=YYYY-MM&status=due|partial|paid|all live in the address (the dashboard links here).
import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { CircleCheck, Pencil, Receipt, RefreshCw, Search, Wallet, WalletCards } from 'lucide-react';
import api, { getErrorMessage } from '../api/axios';
import CollectionCard from '../components/CollectionCard.jsx';
import PaymentDetailSheet from '../components/PaymentDetailSheet.jsx';
import RecordPaymentModal from '../components/RecordPaymentModal.jsx';
import Alert from '../components/ui/Alert.jsx';
import Avatar from '../components/ui/Avatar.jsx';
import Button from '../components/ui/Button.jsx';
import CardMenu from '../components/ui/CardMenu.jsx';
import EmptyState from '../components/ui/EmptyState.jsx';
import MonthPicker from '../components/ui/MonthPicker.jsx';
import PageHeader from '../components/ui/PageHeader.jsx';
import SearchInput from '../components/ui/SearchInput.jsx';
import { StatusBadge } from '../components/ui/Badge.jsx';
import { SkeletonGrid } from '../components/ui/Skeleton.jsx';
import { useToast } from '../components/ui/Toast.jsx';
import { currentMonth, formatINR, formatMonth, formatShortDate, isMonth, PAYMENT_ORDER } from '../utils/format';

const TABS = ['due', 'partial', 'paid', 'all'];

// Which payments each tab shows. "Rent due" = everyone who still owes (nothing paid or part paid).
const IN_TAB = {
  due: (p) => p.status !== 'paid',
  partial: (p) => p.status === 'partial',
  paid: (p) => p.status === 'paid',
  all: () => true,
};

function tabFromUrl(value) {
  if (value === 'pending') return 'due'; // older links
  return TABS.includes(value) ? value : 'due';
}

export default function Payments() {
  const { t } = useTranslation();
  const toast = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const month = isMonth(searchParams.get('month')) ? searchParams.get('month') : currentMonth();
  const tab = tabFromUrl(searchParams.get('status'));

  const [data, setData] = useState(null); // { payments, totals }
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [generating, setGenerating] = useState(false);
  const [selectedId, setSelectedId] = useState(null); // details sheet
  const [recording, setRecording] = useState(null);

  function setParams(next) {
    setSearchParams({ month, status: tab, ...next }, { replace: true });
  }

  async function load() {
    try {
      const res = await api.get('/payments', { params: { month } });
      setData(res.data);
      setError('');
    } catch (err) {
      setError(getErrorMessage(err));
    }
  }

  useEffect(() => {
    setData(null);
    setSelectedId(null);
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [month]);

  async function handleGenerate() {
    setGenerating(true);
    try {
      const res = await api.post('/payments/generate', { month });
      const created = res.data.created;
      toast.success(created > 0 ? t('payments.generated', { count: created }) : t('payments.nothingToGenerate'));
      load();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setGenerating(false);
    }
  }

  const payments = data?.payments || [];
  const totals = data?.totals || { total_due: 0, total_collected: 0, total_pending: 0 };
  const generated = payments.length > 0;
  const collection = {
    generated,
    total_due: totals.total_due,
    collected: totals.total_collected,
    balance: totals.total_pending,
    due_count: payments.filter((p) => p.status !== 'paid').length,
    percent: totals.total_due > 0 ? Math.round((totals.total_collected / totals.total_due) * 100) : 0,
  };

  // Search: name, room or receipt number
  const term = search.trim().toLowerCase();
  const matching = payments.filter(
    (p) =>
      !term ||
      p.resident_name.toLowerCase().includes(term) ||
      (p.room_no || '').toLowerCase().includes(term) ||
      (p.receipts || []).some((r) => r.receipt_no.toLowerCase().includes(term))
  );
  const visible = matching
    .filter(IN_TAB[tab])
    .sort((a, b) => PAYMENT_ORDER[a.status] - PAYMENT_ORDER[b.status] || a.resident_name.localeCompare(b.resident_name));
  const selected = selectedId ? payments.find((p) => p.id === selectedId) : null;

  function emptyText() {
    if (term) return { icon: Search, title: t('payments.noMatch'), text: t('rooms.noMatch.text') };
    if (tab === 'due') return { icon: CircleCheck, title: t('payments.empty.due', { month: formatMonth(month) }) };
    if (tab === 'partial') return { icon: Wallet, title: t('payments.empty.partial') };
    if (tab === 'paid') return { icon: Wallet, title: t('payments.empty.paid', { month: formatMonth(month) }) };
    return { icon: Wallet, title: t('payments.noMatch') };
  }

  return (
    <div className="page">
      <PageHeader
        title={t('payments.title')}
        actions={
          generated && (
            <CardMenu
              label={t('common.moreActions')}
              items={[{ label: t('payments.generateNew'), icon: RefreshCw, onClick: handleGenerate }]}
            />
          )
        }
      />

      <div className="pay-sticky">
        <MonthPicker value={month} onChange={(m) => setParams({ month: m })} />
        {generated && <SearchInput value={search} onChange={setSearch} placeholder={t('payments.searchReceipt')} />}
      </div>

      <Alert>{error}</Alert>

      {!data && !error && <SkeletonGrid count={4} columns="cards-2" />}

      {data && !generated && (
        <EmptyState
          className="empty-hero"
          icon={WalletCards}
          title={t('payments.notGenerated.title', { month: formatMonth(month) })}
          text={t('payments.notGenerated.text')}
          action={
            <Button icon={Receipt} loading={generating} onClick={handleGenerate}>
              {t('common.actions.generateRent')}
            </Button>
          }
        />
      )}

      {data && generated && (
        <>
          <CollectionCard collection={collection} month={month} compact />

          <div className="segmented" role="tablist" aria-label={t('payments.tabs.label')}>
            {TABS.map((value) => {
              const count = matching.filter(IN_TAB[value]).length;
              return (
                <button
                  key={value}
                  type="button"
                  role="tab"
                  aria-selected={tab === value}
                  className={`segment ${tab === value ? 'active' : ''}`}
                  onClick={() => setParams({ status: value })}
                >
                  <span className="segment-label">{t(`payments.tabs.${value}`)}</span>
                  <span className="segment-count">{count}</span>
                </button>
              );
            })}
          </div>

          {visible.length === 0 ? (
            <EmptyState {...emptyText()} />
          ) : (
            <div className="grid cards-2">
              {visible.map((p) => (
                <PaymentCard
                  key={p.id}
                  payment={p}
                  onOpen={() => setSelectedId(p.id)}
                  onRecord={() => setRecording(p)}
                />
              ))}
            </div>
          )}
        </>
      )}

      {selected && !recording && (
        <PaymentDetailSheet
          payment={selected}
          onClose={() => setSelectedId(null)}
          onRecord={() => setRecording(selected)}
          onChanged={(text) => {
            toast.success(text);
            load();
          }}
        />
      )}

      {recording && (
        <RecordPaymentModal
          payment={recording}
          residentName={recording.resident_name}
          roomNo={recording.room_no}
          onClose={() => setRecording(null)}
        />
      )}
    </div>
  );
}

function PaymentCard({ payment: p, onOpen, onRecord }) {
  const { t } = useTranslation();
  const balance = Math.max(p.amount_due - p.amount_paid, 0);
  const paid = p.status === 'paid';

  return (
    <article
      className={`card pay-card status-${p.status}`}
      role="button"
      tabIndex={0}
      onClick={onOpen}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onOpen();
        }
      }}
      aria-label={t('payments.openDetails', { name: p.resident_name })}
    >
      <div className="pay-card-main">
        <div className="pay-card-who">
          <Avatar name={p.resident_name} />
          <div className="min-0">
            <div className="person-name">{p.resident_name}</div>
            <div className="small muted">
              {p.room_no ? t('common.roomNo', { room: p.room_no }) : t('residents.noRoom')}
            </div>
          </div>
        </div>
        <div className="pay-card-money">
          {paid ? (
            <>
              <div className="pay-amount text-success">{t('payments.card.paid', { amount: formatINR(p.amount_paid) })}</div>
              <div className="small muted">
                {formatShortDate(p.paid_date)}
                {p.mode ? ` · ${t(`common.modes.${p.mode}`)}` : ''}
              </div>
            </>
          ) : (
            <>
              <div className={`pay-amount ${p.status === 'partial' ? 'text-warning' : 'text-danger'}`}>
                {t('payments.card.due', { amount: formatINR(balance) })}
              </div>
              {p.status === 'partial' && (
                <div className="small muted">{t('payments.card.paidSoFar', { amount: formatINR(p.amount_paid) })}</div>
              )}
            </>
          )}
        </div>
      </div>

      <div className="card-footer">
        <StatusBadge status={p.status} />
        <Button
          size="sm"
          variant={paid ? 'secondary' : 'primary'}
          icon={paid ? Pencil : Wallet}
          onClick={(e) => {
            e.stopPropagation();
            if (paid) onOpen();
            else onRecord();
          }}
        >
          {paid ? t('common.edit') : t('common.actions.recordPayment')}
        </Button>
      </div>
    </article>
  );
}

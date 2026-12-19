// Resident profile: header card, info cards, payment summary and payment history timeline.
import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  ArrowLeft,
  CalendarDays,
  DoorOpen,
  IndianRupee,
  LogOut,
  Mail,
  Pencil,
  Phone,
  PhoneCall,
  PiggyBank,
  Receipt,
  ReceiptText,
  UserMinus,
  Wallet,
} from 'lucide-react';
import api, { getErrorMessage } from '../api/axios';
import { useHostel } from '../context/HostelContext.jsx';
import LeaveModal from '../components/LeaveModal.jsx';
import RecordPaymentModal from '../components/RecordPaymentModal.jsx';
import ResidentForm from '../components/ResidentForm.jsx';
import Alert from '../components/ui/Alert.jsx';
import Avatar from '../components/ui/Avatar.jsx';
import Badge, { StatusBadge } from '../components/ui/Badge.jsx';
import Button from '../components/ui/Button.jsx';
import Card from '../components/ui/Card.jsx';
import EmptyState from '../components/ui/EmptyState.jsx';
import StatCard from '../components/ui/StatCard.jsx';
import { Skeleton, SkeletonGrid } from '../components/ui/Skeleton.jsx';
import { useToast } from '../components/ui/Toast.jsx';
import { durationSince, formatDate, formatINR, formatMonth, formatShortDate } from '../utils/format';

export default function ResidentDetail() {
  const { t } = useTranslation();
  const { id } = useParams();
  const { path } = useHostel();
  const toast = useToast();
  const [resident, setResident] = useState(null);
  const [error, setError] = useState('');
  const [editing, setEditing] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [recording, setRecording] = useState(null);

  async function load() {
    try {
      const res = await api.get(`/residents/${id}`);
      setResident(res.data);
      setError('');
    } catch (err) {
      setError(getErrorMessage(err));
    }
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  function done(text) {
    setEditing(false);
    setLeaving(false);
    setRecording(null);
    toast.success(text);
    load();
  }

  const backLink = (
    <Link className="back-link" to={path('/residents')}>
      <ArrowLeft size={18} /> {t('sidebar.residents')}
    </Link>
  );

  if (error) {
    return (
      <div className="page">
        {backLink}
        <Alert>{error}</Alert>
      </div>
    );
  }

  if (!resident) {
    return (
      <div className="page" role="status" aria-label={t('common.loading')}>
        {backLink}
        <div className="card row gap-16">
          <Skeleton width={64} height={64} radius="50%" />
          <div className="stack gap-8 grow">
            <Skeleton width="40%" height={22} />
            <Skeleton width="60%" height={14} />
          </div>
        </div>
        <SkeletonGrid count={4} columns="cards-4" lines={1} />
      </div>
    );
  }

  const payments = resident.payments;
  const totalPaid = payments.reduce((sum, p) => sum + p.amount_paid, 0);
  const totalPending = payments.reduce((sum, p) => sum + (p.amount_due - p.amount_paid), 0);

  // "Paid on 03 Dec · UPI · note" or "Not paid yet"
  function paymentLine(p) {
    const parts = p.paid_date
      ? [t('residentProfile.paidOn', { date: formatShortDate(p.paid_date) }), p.mode ? t(`common.modes.${p.mode}`) : '-']
      : [t('residentProfile.notPaidYet')];
    if (p.note) parts.push(p.note);
    return parts.join(' · ');
  }

  return (
    <div className="page">
      {backLink}

      <Card className="profile-hero">
        <div className="row gap-16 start min-0">
          <Avatar name={resident.name} size="lg" />
          <div className="stack gap-8 min-0">
            <div className="row gap-8 wrap">
              <h1 className="profile-name">{resident.name}</h1>
              <StatusBadge status={resident.status} />
            </div>
            <div className="row gap-8 wrap">
              <Badge tone="primary" icon={DoorOpen}>
                {resident.room_no ? t('common.roomNo', { room: resident.room_no }) : t('residents.noRoom')}
              </Badge>
              <a className="phone-link" href={`tel:${resident.phone}`}>
                <Phone size={14} aria-hidden="true" /> {resident.phone}
              </a>
              {resident.email && (
                <a className="phone-link" href={`mailto:${resident.email}`}>
                  <Mail size={14} aria-hidden="true" /> {resident.email}
                </a>
              )}
            </div>
          </div>
        </div>
        <div className="row gap-8 wrap">
          <Button variant="secondary" icon={Pencil} onClick={() => setEditing(true)}>
            {t('common.edit')}
          </Button>
          {resident.status === 'active' && (
            <Button variant="danger" icon={UserMinus} onClick={() => setLeaving(true)}>
              {t('residents.movedOut')}
            </Button>
          )}
        </div>
      </Card>

      <div className="grid info-cards">
        <InfoCard
          icon={CalendarDays}
          label={t('residents.form.joinDate')}
          value={formatDate(resident.join_date)}
          hint={resident.status === 'active' ? durationSince(resident.join_date) : null}
        />
        <InfoCard icon={IndianRupee} label={t('residentProfile.monthlyRent')} value={formatINR(resident.monthly_rent)} />
        <InfoCard icon={PiggyBank} label={t('residentProfile.deposit')} value={formatINR(resident.deposit)} />
        <InfoCard
          icon={PhoneCall}
          label={t('residents.form.emergency')}
          value={
            resident.emergency_contact ? (
              <a href={`tel:${resident.emergency_contact}`}>{resident.emergency_contact}</a>
            ) : (
              '-'
            )
          }
        />
        {resident.status === 'left' && (
          <InfoCard icon={LogOut} label={t('residents.leave.date')} value={formatDate(resident.leave_date)} />
        )}
      </div>

      <h2 className="section-title">{t('sidebar.payments')}</h2>
      <div className="grid cards-2">
        <StatCard icon={Wallet} label={t('residentProfile.totalPaid')} value={formatINR(totalPaid)} tone="success" />
        <StatCard
          icon={Receipt}
          label={t('residentProfile.totalBalance')}
          value={formatINR(totalPending)}
          tone={totalPending > 0 ? 'danger' : 'neutral'}
        />
      </div>

      {payments.length === 0 ? (
        <EmptyState
          icon={Receipt}
          title={t('residentProfile.noPayments.title')}
          text={t('residentProfile.noPayments.text')}
          action={
            <Button to={path('/payments')} icon={Wallet} variant="secondary">
              {t('dashboard.goToPayments')}
            </Button>
          }
        />
      ) : (
        <ol className="timeline">
          {payments.map((p) => (
            <li key={p.id} className="timeline-item">
              <span className={`timeline-dot dot-${p.status}`} aria-hidden="true" />
              <Card className="timeline-card">
                <div className="row between gap-8 wrap">
                  <h3 className="timeline-month">{formatMonth(p.month)}</h3>
                  <StatusBadge status={p.status} />
                </div>
                <div className="money-row">
                  <div>
                    <div className="mini-label">{t('common.money.due')}</div>
                    <div className="strong">{formatINR(p.amount_due)}</div>
                  </div>
                  <div>
                    <div className="mini-label">{t('common.money.paid')}</div>
                    <div className="strong text-success">{formatINR(p.amount_paid)}</div>
                  </div>
                  <div>
                    <div className="mini-label">{t('common.money.balance')}</div>
                    <div className={`strong ${p.amount_due - p.amount_paid > 0 ? 'text-danger' : ''}`}>
                      {formatINR(p.amount_due - p.amount_paid)}
                    </div>
                  </div>
                </div>
                {p.receipts?.length > 0 && (
                  <div className="receipt-chips" aria-label={t('payments.detail.receipts')}>
                    {p.receipts.map((r) => (
                      <Link
                        key={r.id}
                        to={path(`/receipts/${r.id}`)}
                        className={`receipt-chip ${r.status === 'cancelled' ? 'cancelled' : ''}`}
                        title={r.status === 'cancelled' ? t('receipts.cancelled') : undefined}
                      >
                        <ReceiptText size={13} aria-hidden="true" />
                        <span className="receipt-chip-no">{r.receipt_no}</span>
                        <span>· {formatINR(r.amount)}</span>
                      </Link>
                    ))}
                  </div>
                )}
                <div className="row between gap-8 wrap">
                  <span className="small muted">{paymentLine(p)}</span>
                  {p.status !== 'paid' && (
                    <Button size="sm" icon={Wallet} onClick={() => setRecording(p)}>
                      {t('common.actions.recordPayment')}
                    </Button>
                  )}
                </div>
              </Card>
            </li>
          ))}
        </ol>
      )}

      {editing && <ResidentForm resident={resident} onSaved={done} onClose={() => setEditing(false)} />}
      {leaving && <LeaveModal resident={resident} onSaved={done} onClose={() => setLeaving(false)} />}
      {recording && (
        <RecordPaymentModal
          payment={recording}
          residentName={resident.name}
          roomNo={resident.room_no}
          onSaved={done}
          onClose={() => setRecording(null)}
        />
      )}
    </div>
  );
}

function InfoCard({ icon: Icon, label, value, hint }) {
  return (
    <Card className="info-card">
      <span className="info-icon">
        <Icon size={18} aria-hidden="true" />
      </span>
      <div className="min-0">
        <div className="mini-label">{label}</div>
        <div className="strong">{value}</div>
        {hint && <div className="small muted">{hint}</div>}
      </div>
    </Card>
  );
}

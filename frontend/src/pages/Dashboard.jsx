// Dashboard for one month (month picker on the right; ?month=YYYY-MM in the address).
// Everything comes from ONE request: GET /api/dashboard?month=
//   collection card, occupancy ring, quick actions, rent due (top 5), recent payments,
//   vacant beds, last 6 months chart.
// Phone: one column. Tablet: 2 columns. Desktop: 3 columns.
import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  ArrowRight,
  BedDouble,
  CircleCheck,
  DoorOpen,
  Plus,
  Receipt,
  ReceiptText,
  UserPlus,
  Wallet,
} from 'lucide-react';
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import api, { getErrorMessage } from '../api/axios';
import { useAuth } from '../context/AuthContext.jsx';
import { useHostel } from '../context/HostelContext.jsx';
import { useTheme } from '../context/ThemeContext.jsx';
import CollectionCard from '../components/CollectionCard.jsx';
import InstallBanner from '../components/InstallBanner.jsx';
import PushCard from '../components/PushCard.jsx';
import RecordPaymentModal from '../components/RecordPaymentModal.jsx';
import ResidentForm from '../components/ResidentForm.jsx';
import ResidentPicker from '../components/ResidentPicker.jsx';
import RoomFormModal from '../components/RoomFormModal.jsx';
import Alert from '../components/ui/Alert.jsx';
import Avatar from '../components/ui/Avatar.jsx';
import Button from '../components/ui/Button.jsx';
import Card from '../components/ui/Card.jsx';
import MonthPicker from '../components/ui/MonthPicker.jsx';
import PageHeader from '../components/ui/PageHeader.jsx';
import { StatusBadge } from '../components/ui/Badge.jsx';
import { Skeleton } from '../components/ui/Skeleton.jsx';
import { useToast } from '../components/ui/Toast.jsx';
import {
  currentMonth,
  formatCompactINR,
  formatINR,
  formatMonth,
  formatMonthName,
  formatShortDate,
  isMonth,
} from '../utils/format';

export default function Dashboard() {
  const { t } = useTranslation();
  const { hostel } = useAuth();
  const managed = useHostel();
  const { path } = managed;
  const toast = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const month = isMonth(searchParams.get('month')) ? searchParams.get('month') : currentMonth();

  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [generating, setGenerating] = useState(false);
  const [dialog, setDialog] = useState(null); // 'resident' | 'room' | 'pick'
  const [recording, setRecording] = useState(null); // payment

  async function load() {
    try {
      const res = await api.get('/dashboard', { params: { month } });
      setData(res.data);
      setError('');
    } catch (err) {
      setError(getErrorMessage(err));
    }
  }

  useEffect(() => {
    setData(null);
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [month]);

  function setMonth(next) {
    setSearchParams({ month: next }, { replace: true });
  }

  async function generateRent() {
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

  function saved(text) {
    setDialog(null);
    toast.success(text);
    load();
  }

  const title = (managed.hostelId ? managed.hostel?.name : hostel?.name) || t('common.appName');

  return (
    <div className="page">
      <PageHeader title={title} actions={<MonthPicker value={month} onChange={setMonth} />} />

      <InstallBanner />
      {/* Rent reminders on the phone: only for the owner (not a superadmin managing this hostel) */}
      {!managed.hostelId && <PushCard />}
      <Alert>{error}</Alert>

      {!data && !error && (
        <div className="dash-grid" role="status" aria-label={t('common.loading')}>
          <div className="card span-2 stack gap-12">
            <Skeleton width={120} height={16} />
            <Skeleton width={200} height={36} />
            <Skeleton height={10} />
          </div>
          <div className="card stack gap-12">
            <Skeleton width={96} height={96} radius="50%" />
            <Skeleton width="70%" height={14} />
          </div>
        </div>
      )}

      {data && (
        <div className="dash-grid">
          <div className="span-2">
            <CollectionCard
              collection={data.collection}
              month={data.month}
              onGenerate={generateRent}
              generating={generating}
            />
          </div>

          <OccupancyCard occupancy={data.occupancy} />

          <div className="span-full">
            <QuickActions
              onAddResident={() => setDialog('resident')}
              onRecord={() => setDialog('pick')}
              onGenerate={generateRent}
              generating={generating}
              onAddRoom={() => setDialog('room')}
            />
          </div>

          <RentDueCard data={data} path={path} onRecord={setRecording} />
          <RecentPaymentsCard payments={data.recent_payments} path={path} />
          <VacantBedsCard
            rooms={data.vacant_rooms}
            hasBeds={data.occupancy.total_beds > 0}
            month={data.month}
            path={path}
          />
          <HistoryCard months={data.last_6_months} />
        </div>
      )}

      {dialog === 'resident' && <ResidentForm onSaved={saved} onClose={() => setDialog(null)} />}
      {dialog === 'room' && <RoomFormModal onSaved={saved} onClose={() => setDialog(null)} />}
      {dialog === 'pick' && (
        <ResidentPicker
          month={month}
          onClose={() => setDialog(null)}
          onPick={(payment) => {
            setDialog(null);
            setRecording(payment);
          }}
        />
      )}
      {recording && (
        <RecordPaymentModal
          payment={{ ...recording, id: recording.payment_id || recording.id, month }}
          residentName={recording.name || recording.resident_name}
          roomNo={recording.room_no}
          onClose={() => setRecording(null)}
        />
      )}
    </div>
  );
}

// Ring with occupancy %: filled beds / total beds
function OccupancyCard({ occupancy }) {
  const { t } = useTranslation();
  const pct = occupancy.percent;
  const radius = 42;
  const circumference = 2 * Math.PI * radius;
  return (
    <Card className="occupancy-card">
      <h2 className="card-title">{t('dashboard.occupancy.title')}</h2>
      <div className="occupancy-body">
        <svg className="ring" viewBox="0 0 100 100" role="img" aria-label={t('dashboard.occupancy.pct', { pct })}>
          <circle cx="50" cy="50" r={radius} className="ring-track" />
          <circle
            cx="50"
            cy="50"
            r={radius}
            className="ring-value"
            strokeDasharray={circumference}
            strokeDashoffset={circumference * (1 - pct / 100)}
          />
          <text x="50" y="50" className="ring-text" dominantBaseline="central" textAnchor="middle">
            {pct}%
          </text>
        </svg>
        <div className="stack gap-4 min-0">
          <div className="strong">
            {t('dashboard.occupancy.occupied', { filled: occupancy.filled_beds, total: occupancy.total_beds })}
          </div>
          <div className="muted small">{t('dashboard.occupancy.vacant', { count: occupancy.vacant_beds })}</div>
        </div>
      </div>
    </Card>
  );
}

function QuickActions({ onAddResident, onRecord, onGenerate, generating, onAddRoom }) {
  const { t } = useTranslation();
  const actions = [
    { label: t('dashboard.actions.addResident'), icon: UserPlus, onClick: onAddResident },
    { label: t('common.actions.recordPayment'), icon: Wallet, onClick: onRecord },
    { label: t('common.actions.generateRent'), icon: Receipt, onClick: onGenerate, busy: generating },
    { label: t('rooms.add'), icon: Plus, onClick: onAddRoom },
  ];
  return (
    <nav className="quick-actions" aria-label={t('dashboard.actions.title')}>
      {actions.map(({ label, icon: Icon, onClick, busy }) => (
        <button key={label} type="button" className="quick-action" onClick={onClick} disabled={busy}>
          <span className="quick-icon">
            <Icon size={22} aria-hidden="true" />
          </span>
          <span className="quick-label">{label}</span>
        </button>
      ))}
    </nav>
  );
}

function CardHead({ title, count, link, linkLabel }) {
  return (
    <div className="card-head">
      <h2 className="card-title">
        {title}
        {count > 0 && <span className="title-count">{count}</span>}
      </h2>
      {link && (
        <Link className="text-link inline-icon-link" to={link}>
          {linkLabel} <ArrowRight size={16} aria-hidden="true" />
        </Link>
      )}
    </div>
  );
}

function RentDueCard({ data, path, onRecord }) {
  const { t } = useTranslation();
  const list = data.rent_due;
  let empty = null;
  if (!data.collection.generated) empty = t('dashboard.rentDue.notGenerated');
  else if (list.length === 0) empty = t('payments.empty.due', { month: formatMonth(data.month) });

  return (
    <Card className="span-2 list-card">
      <CardHead
        title={t('dashboard.pendingTitle')}
        count={data.rent_due_count}
        link={list.length > 0 ? path(`/payments?month=${data.month}&status=due`) : null}
        linkLabel={t('common.viewAll')}
      />
      {empty ? (
        <div className="list-empty">
          {data.collection.generated && <CircleCheck size={20} aria-hidden="true" />}
          <span>{empty}</span>
        </div>
      ) : (
        <ul className="due-list">
          {list.map((p) => (
            <li key={p.payment_id} className="due-row">
              <Avatar name={p.name} size="sm" />
              <div className="grow min-0">
                <Link className="name-link strong" to={path(`/residents/${p.resident_id}`)}>
                  {p.name}
                </Link>
                <div className="small muted">
                  {p.room_no ? t('common.roomNo', { room: p.room_no }) : t('residents.noRoom')}
                </div>
              </div>
              <div className="due-amount">
                <span className={`strong ${p.status === 'partial' ? 'text-warning' : 'text-danger'}`}>
                  {formatINR(p.balance)}
                </span>
                <StatusBadge status={p.status} />
              </div>
              <Button size="sm" onClick={() => onRecord(p)}>
                {t('dashboard.record')}
              </Button>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

function RecentPaymentsCard({ payments, path }) {
  const { t } = useTranslation();
  return (
    <Card className="list-card">
      <CardHead title={t('dashboard.recent.title')} />
      {payments.length === 0 ? (
        <div className="list-empty">
          <span>{t('dashboard.recent.empty')}</span>
        </div>
      ) : (
        <ul className="recent-list">
          {payments.map((p) => (
            <li key={p.id}>
              <Link className="recent-row" to={path(`/receipts/${p.id}`)}>
                <span className="receipt-row-icon">
                  <ReceiptText size={18} aria-hidden="true" />
                </span>
                <span className="grow min-0">
                  <span className="recent-name">{p.name}</span>
                  <span className="small muted recent-meta">
                    {p.receipt_no} · {t(`common.modes.${p.mode}`)} · {formatShortDate(p.paid_date)}
                  </span>
                </span>
                <span className="strong text-success">{formatINR(p.amount)}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

function VacantBedsCard({ rooms, hasBeds, month, path }) {
  const { t } = useTranslation();
  const beds = rooms.reduce((sum, r) => sum + r.vacant, 0);
  return (
    <Card className="list-card">
      <CardHead title={t('dashboard.vacant.title')} count={beds} />
      {rooms.length === 0 ? (
        <div className="list-empty">
          {hasBeds && <BedDouble size={20} aria-hidden="true" />}
          <span>{hasBeds ? t('dashboard.vacant.empty') : t('rooms.empty.title')}</span>
        </div>
      ) : (
        <div className="vacant-chips">
          {rooms.map((r) => (
            <Link key={r.id} className="vacant-chip" to={path(`/rooms/${r.id}?month=${month}`)}>
              <DoorOpen size={14} aria-hidden="true" />
              {r.room_no} · {t('rooms.card.vacant', { count: r.vacant })}
            </Link>
          ))}
        </div>
      )}
    </Card>
  );
}

// Chart colours per theme: blue = collected, grey = due
const CHART_COLOURS = {
  light: { grid: '#EEF2F6', tick: '#6B7280', cursor: 'rgba(59, 130, 246, 0.06)', due: '#E5E7EB', collected: '#3B82F6' },
  dark: { grid: '#253041', tick: '#9CA3AF', cursor: 'rgba(59, 130, 246, 0.12)', due: '#334155', collected: '#3B82F6' },
};

// Tooltip box in the theme's card colours (inline styles can use the CSS variables)
const TOOLTIP_STYLE = {
  background: 'var(--card)',
  border: '1px solid var(--border)',
  borderRadius: 10,
  color: 'var(--text)',
  boxShadow: 'var(--shadow-hover)',
};

function HistoryCard({ months }) {
  const { t } = useTranslation();
  const { theme } = useTheme();
  const colours = CHART_COLOURS[theme] || CHART_COLOURS.light;
  const rows = months.map((m) => ({ ...m, label: formatMonthName(m.month) }));
  const hasData = rows.some((m) => m.due > 0 || m.collected > 0);
  return (
    <Card className="span-2 chart-card">
      <CardHead title={t('dashboard.history.title')} />
      {!hasData ? (
        <div className="list-empty">
          <span>{t('dashboard.history.empty')}</span>
        </div>
      ) : (
        <div className="chart-box">
          <ResponsiveContainer width="100%" height={220}>
            <BarChart data={rows} margin={{ top: 8, right: 4, bottom: 0, left: 0 }} barGap={2} barCategoryGap="22%">
              <CartesianGrid vertical={false} stroke={colours.grid} />
              <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fontSize: 12, fill: colours.tick }} />
              <YAxis
                tickFormatter={formatCompactINR}
                tickLine={false}
                axisLine={false}
                width={52}
                tick={{ fontSize: 11, fill: colours.tick }}
              />
              <Tooltip
                formatter={(value, name) => [formatINR(value), name]}
                labelFormatter={(label, items) => (items?.[0] ? formatMonth(items[0].payload.month) : label)}
                cursor={{ fill: colours.cursor }}
                contentStyle={TOOLTIP_STYLE}
                labelStyle={{ color: 'var(--text)', fontWeight: 600 }}
              />
              <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 12 }} />
              {/* Grey = due, blue = collected */}
              <Bar dataKey="due" name={t('common.money.due')} fill={colours.due} radius={[4, 4, 0, 0]} />
              <Bar dataKey="collected" name={t('common.money.collected')} fill={colours.collected} radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </Card>
  );
}

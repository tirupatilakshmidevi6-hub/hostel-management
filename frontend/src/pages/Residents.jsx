// Residents as cards: search, status chips with counts, room filter, this month's rent status.
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { CalendarDays, DoorOpen, Pencil, Phone, Plus, UserMinus, Users } from 'lucide-react';
import api, { getErrorMessage } from '../api/axios';
import { useHostel } from '../context/HostelContext.jsx';
import LeaveModal from '../components/LeaveModal.jsx';
import ResidentForm from '../components/ResidentForm.jsx';
import Alert from '../components/ui/Alert.jsx';
import Avatar from '../components/ui/Avatar.jsx';
import Badge, { StatusBadge } from '../components/ui/Badge.jsx';
import Button from '../components/ui/Button.jsx';
import Card from '../components/ui/Card.jsx';
import CardMenu from '../components/ui/CardMenu.jsx';
import EmptyState from '../components/ui/EmptyState.jsx';
import FilterChips from '../components/ui/FilterChips.jsx';
import PageHeader from '../components/ui/PageHeader.jsx';
import SearchInput from '../components/ui/SearchInput.jsx';
import { SkeletonGrid } from '../components/ui/Skeleton.jsx';
import { useToast } from '../components/ui/Toast.jsx';
import { currentMonth, durationSince, formatDate, formatINR, formatMonth } from '../utils/format';

export default function Residents() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { path } = useHostel();
  const toast = useToast();
  const month = currentMonth();

  const [residents, setResidents] = useState(null);
  const [payments, setPayments] = useState({}); // resident_id -> this month's payment entry
  const [rooms, setRooms] = useState([]);
  const [error, setError] = useState('');
  const [status, setStatus] = useState('active');
  const [roomId, setRoomId] = useState('');
  const [search, setSearch] = useState('');
  const [editing, setEditing] = useState(null); // null = closed, {} = new, resident = edit
  const [leaving, setLeaving] = useState(null);

  async function load() {
    try {
      // All residents (filtered here, so the chips can show counts) + this month's payments + rooms
      const [res, pay, rm] = await Promise.all([
        api.get('/residents'),
        api.get('/payments', { params: { month } }),
        api.get('/rooms', { params: { month } }),
      ]);
      setResidents(res.data);
      setPayments(Object.fromEntries(pay.data.payments.map((p) => [p.resident_id, p])));
      setRooms(rm.data.rooms);
      setError('');
    } catch (err) {
      setError(getErrorMessage(err));
    }
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function done(text) {
    setEditing(null);
    setLeaving(null);
    toast.success(text);
    load();
  }

  const list = residents || [];
  const term = search.trim().toLowerCase();
  const matching = list.filter(
    (r) =>
      (!roomId || String(r.room_id) === roomId) &&
      (!term || r.name.toLowerCase().includes(term) || r.phone.includes(term))
  );
  const chipOptions = [
    {
      value: 'active',
      label: t('common.residentStatus.active'),
      count: matching.filter((r) => r.status === 'active').length,
    },
    { value: 'left', label: t('common.residentStatus.left'), count: matching.filter((r) => r.status === 'left').length },
    { value: 'all', label: t('common.all'), count: matching.length },
  ];
  const visible = matching.filter((r) => status === 'all' || r.status === status);
  const activeCount = list.filter((r) => r.status === 'active').length;

  return (
    <div className="page">
      <PageHeader
        title={t('residents.title')}
        count={residents ? activeCount : undefined}
        subtitle={
          residents ? t('residents.subtitle', { active: activeCount, left: list.length - activeCount }) : undefined
        }
        actions={
          <Button icon={Plus} onClick={() => setEditing({})}>
            {t('residents.add')}
          </Button>
        }
      />

      <Alert>{error}</Alert>

      {!residents && !error && <SkeletonGrid count={6} columns="cards-3" />}

      {residents && list.length === 0 && (
        <EmptyState
          icon={Users}
          title={t('residents.empty.title')}
          text={t('residents.empty.text')}
          action={
            <Button icon={Plus} onClick={() => setEditing({})}>
              {t('residents.add')}
            </Button>
          }
        />
      )}

      {residents && list.length > 0 && (
        <>
          <div className="filter-bar">
            <FilterChips options={chipOptions} value={status} onChange={setStatus} label={t('residents.filterStatus')} />
            <div className="filter-inputs">
              <SearchInput value={search} onChange={setSearch} placeholder={t('residents.search')} />
              <select value={roomId} onChange={(e) => setRoomId(e.target.value)} aria-label={t('residents.filterRoom')}>
                <option value="">{t('rooms.filters.all')}</option>
                {rooms.map((room) => (
                  <option key={room.id} value={room.id}>
                    {t('common.roomNo', { room: room.room_no })}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {visible.length === 0 ? (
            <EmptyState icon={Users} title={t('residents.noMatch')} text={t('rooms.noMatch.text')} />
          ) : (
            <div className="grid cards-3">
              {visible.map((r) => (
                <ResidentCard
                  key={r.id}
                  resident={r}
                  payment={payments[r.id]}
                  month={month}
                  onOpen={() => navigate(path(`/residents/${r.id}`))}
                  onEdit={() => setEditing(r)}
                  onLeave={() => setLeaving(r)}
                />
              ))}
            </div>
          )}
        </>
      )}

      {editing && <ResidentForm resident={editing} onSaved={done} onClose={() => setEditing(null)} />}
      {leaving && <LeaveModal resident={leaving} onSaved={done} onClose={() => setLeaving(null)} />}
    </div>
  );
}

function ResidentCard({ resident: r, payment, month, onOpen, onEdit, onLeave }) {
  const { t } = useTranslation();
  const menuItems = [{ label: t('common.edit'), icon: Pencil, onClick: onEdit }];
  if (r.status === 'active') {
    menuItems.push({ label: t('residents.movedOut'), icon: UserMinus, onClick: onLeave, danger: true });
  }

  // This month's rent: active residents without an entry show "Not generated"
  const rentStatus = payment ? payment.status : r.status === 'active' ? 'not-generated' : null;
  const balance = payment ? payment.amount_due - payment.amount_paid : 0;

  return (
    <Card onClick={onOpen} className="person-card" aria-label={r.name}>
      <div className="row between start gap-8">
        <div className="row gap-12 min-0">
          <Avatar name={r.name} />
          <div className="min-0">
            <div className="person-name">{r.name}</div>
            <StatusBadge status={r.status} />
          </div>
        </div>
        <CardMenu label={t('residents.actionsFor', { name: r.name })} items={menuItems} />
      </div>

      <div className="row gap-8 wrap">
        <Badge tone="primary" icon={DoorOpen}>
          {r.room_no ? t('common.roomNo', { room: r.room_no }) : t('residents.noRoom')}
        </Badge>
        <a className="phone-link" href={`tel:${r.phone}`} onClick={(e) => e.stopPropagation()}>
          <Phone size={14} aria-hidden="true" /> {r.phone}
        </a>
      </div>

      <div className="muted small row gap-6">
        <CalendarDays size={14} aria-hidden="true" />
        {r.status === 'left'
          ? t('residents.joinedLeft', { joined: formatDate(r.join_date), left: formatDate(r.leave_date) })
          : t('residents.joinedFor', { joined: formatDate(r.join_date), duration: durationSince(r.join_date) })}
      </div>

      {rentStatus && (
        <div className="card-footer">
          <span className="small muted">{t('residents.monthRent', { month: formatMonth(month) })}</span>
          <span className="row gap-6 wrap">
            {balance > 0 && (
              <span className="small strong text-danger">{t('common.money.amountDue', { amount: formatINR(balance) })}</span>
            )}
            <StatusBadge status={rentStatus} />
          </span>
        </div>
      )}
    </Card>
  );
}

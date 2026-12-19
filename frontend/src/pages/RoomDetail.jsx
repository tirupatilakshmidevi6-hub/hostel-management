// One room: details, roommates with this month's payment, and empty beds.
import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ArrowLeft, BedSingle, CalendarDays, DoorOpen, Pencil, Phone, Trash2, UserPlus, Wallet } from 'lucide-react';
import api, { getErrorMessage } from '../api/axios';
import { useHostel } from '../context/HostelContext.jsx';
import BedDots from '../components/BedDots.jsx';
import RecordPaymentModal from '../components/RecordPaymentModal.jsx';
import ResidentForm from '../components/ResidentForm.jsx';
import RoomFormModal from '../components/RoomFormModal.jsx';
import Alert from '../components/ui/Alert.jsx';
import Avatar from '../components/ui/Avatar.jsx';
import Badge, { StatusBadge } from '../components/ui/Badge.jsx';
import Button from '../components/ui/Button.jsx';
import Card from '../components/ui/Card.jsx';
import MonthPicker from '../components/ui/MonthPicker.jsx';
import ProgressBar from '../components/ui/ProgressBar.jsx';
import { Skeleton, SkeletonGrid } from '../components/ui/Skeleton.jsx';
import { useToast } from '../components/ui/Toast.jsx';
import { currentMonth, formatDate, formatINR, formatMonth, percent } from '../utils/format';
import { roomMeta } from './Rooms.jsx';

export default function RoomDetail() {
  const { t } = useTranslation();
  const { id } = useParams();
  const navigate = useNavigate();
  const { path } = useHostel();
  const toast = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const month = searchParams.get('month') || currentMonth();

  const [data, setData] = useState(null); // { room, residents }
  const [error, setError] = useState('');
  const [editingRoom, setEditingRoom] = useState(false);
  const [addingResident, setAddingResident] = useState(false);
  const [recording, setRecording] = useState(null); // resident whose payment is being recorded

  async function loadRoom() {
    try {
      const res = await api.get(`/rooms/${id}`, { params: { month } });
      setData(res.data);
      setError('');
    } catch (err) {
      setError(getErrorMessage(err));
    }
  }

  useEffect(() => {
    loadRoom();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, month]);

  function done(text) {
    setEditingRoom(false);
    setAddingResident(false);
    setRecording(null);
    toast.success(text);
    loadRoom();
  }

  async function handleDelete() {
    const { room } = data;
    if (room.filled > 0) {
      toast.error(t('errors.ROOM_HAS_RESIDENTS'));
      return;
    }
    if (!window.confirm(t('rooms.deleteConfirm', { room: room.room_no }))) return;
    try {
      await api.delete(`/rooms/${room.id}`);
      toast.success(t('rooms.toast.deleted', { room: room.room_no }));
      navigate(path(`/rooms?month=${month}`), { replace: true });
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  }

  const backLink = (
    <Link className="back-link" to={path(`/rooms?month=${month}`)}>
      <ArrowLeft size={18} /> {t('sidebar.rooms')}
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

  if (!data) {
    return (
      <div className="page" role="status" aria-label={t('common.loading')}>
        {backLink}
        <div className="card stack gap-12">
          <Skeleton width={180} height={28} />
          <Skeleton width="50%" height={14} />
          <Skeleton height={8} />
        </div>
        <SkeletonGrid count={3} columns="cards-3" />
      </div>
    );
  }

  const { room, residents } = data;

  return (
    <div className="page">
      {backLink}

      <Card className="room-hero">
        <div className="row between start wrap gap-16">
          <div className="row gap-16 min-0">
            <span className="room-icon large">
              <DoorOpen size={28} aria-hidden="true" />
            </span>
            <div className="stack gap-4 min-0">
              <h1 className="room-title">{t('common.roomNo', { room: room.room_no })}</h1>
              <div className="muted">
                {roomMeta(room, t)} · {formatINR(room.rent_per_bed)} {t('rooms.card.perBed')}
              </div>
            </div>
          </div>
          <div className="row gap-8 wrap">
            <Button variant="secondary" icon={Pencil} onClick={() => setEditingRoom(true)}>
              {t('common.edit')}
            </Button>
            <Button variant="danger" icon={Trash2} onClick={handleDelete}>
              {t('common.delete')}
            </Button>
          </div>
        </div>
        <div className="stack gap-8">
          <div className="row between wrap gap-8">
            <BedDots filled={room.filled} capacity={room.capacity} />
            <span className="row gap-8 wrap">
              <span className="small strong">{t('rooms.card.occupied', { filled: room.filled, total: room.capacity })}</span>
              {room.empty === 0 ? (
                <Badge tone="danger">{t('rooms.card.full')}</Badge>
              ) : (
                <Badge tone="success">{t('rooms.card.vacant', { count: room.empty })}</Badge>
              )}
            </span>
          </div>
          <ProgressBar
            value={percent(room.filled, room.capacity)}
            tone={room.empty === 0 ? 'danger' : 'primary'}
            label={t('rooms.card.bedsLabel')}
          />
        </div>
      </Card>

      <div className="section-head">
        <h2 className="section-title">{t('roomDetail.roommates', { month: formatMonth(month) })}</h2>
        <MonthPicker value={month} onChange={(m) => setSearchParams({ month: m }, { replace: true })} />
      </div>

      <div className="grid cards-3">
        {residents.map((r) => (
          <RoommateCard key={r.id} resident={r} onRecord={() => setRecording(r)} />
        ))}

        {/* One card per empty bed */}
        {Array.from({ length: room.empty }, (_, i) => (
          <div className="card empty-bed-card" key={`empty-${i}`}>
            <span className="empty-bed-icon">
              <BedSingle size={26} aria-hidden="true" />
            </span>
            <div className="muted strong">{t('roomDetail.emptyBed')}</div>
            <Button icon={UserPlus} onClick={() => setAddingResident(true)}>
              {t('residents.add')}
            </Button>
          </div>
        ))}
      </div>

      {editingRoom && <RoomFormModal room={room} onSaved={done} onClose={() => setEditingRoom(false)} />}

      {addingResident && room.empty > 0 && (
        <ResidentForm
          defaults={{ room_id: room.id, monthly_rent: room.rent_per_bed }}
          onSaved={done}
          onClose={() => setAddingResident(false)}
        />
      )}

      {recording && (
        <RecordPaymentModal
          payment={recording.payment}
          residentName={recording.name}
          roomNo={room.room_no}
          onSaved={done}
          onClose={() => setRecording(null)}
        />
      )}
    </div>
  );
}

function RoommateCard({ resident, onRecord }) {
  const { t } = useTranslation();
  const { path } = useHostel();
  const p = resident.payment;
  return (
    <Card className="person-card">
      <div className="row between start gap-8">
        <div className="row gap-12 min-0">
          <Avatar name={resident.name} />
          <div className="min-0">
            <div className="person-name">{resident.name}</div>
            <a className="phone-link" href={`tel:${resident.phone}`}>
              <Phone size={14} aria-hidden="true" /> {resident.phone}
            </a>
          </div>
        </div>
        <StatusBadge status={p ? p.status : 'not-generated'} />
      </div>

      <div className="muted small row gap-6">
        <CalendarDays size={14} aria-hidden="true" /> {t('common.joined', { date: formatDate(resident.join_date) })}
      </div>

      {p ? (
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
      ) : (
        <p className="small muted">{t('roomDetail.notGenerated')}</p>
      )}

      <div className="card-actions">
        <Button
          size="sm"
          icon={Wallet}
          onClick={onRecord}
          disabled={!p}
          title={p ? undefined : t('roomDetail.generateFirst')}
        >
          {t('common.actions.recordPayment')}
        </Button>
        <Button size="sm" variant="secondary" to={path(`/residents/${resident.id}`)}>
          {t('roomDetail.viewProfile')}
        </Button>
      </div>
    </Card>
  );
}

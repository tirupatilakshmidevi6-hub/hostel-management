// Rooms as cards with bed and payment status for the selected month.
import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { BedDouble, DoorOpen, Pencil, Plus, Trash2, Users, BedSingle } from 'lucide-react';
import api, { getErrorMessage } from '../api/axios';
import { useHostel } from '../context/HostelContext.jsx';
import BedDots from '../components/BedDots.jsx';
import RoomFormModal from '../components/RoomFormModal.jsx';
import Alert from '../components/ui/Alert.jsx';
import Badge from '../components/ui/Badge.jsx';
import Button from '../components/ui/Button.jsx';
import Card from '../components/ui/Card.jsx';
import CardMenu from '../components/ui/CardMenu.jsx';
import EmptyState from '../components/ui/EmptyState.jsx';
import FilterChips from '../components/ui/FilterChips.jsx';
import MonthPicker from '../components/ui/MonthPicker.jsx';
import PageHeader from '../components/ui/PageHeader.jsx';
import ProgressBar from '../components/ui/ProgressBar.jsx';
import SearchInput from '../components/ui/SearchInput.jsx';
import StatCard from '../components/ui/StatCard.jsx';
import { SkeletonGrid, SkeletonStats } from '../components/ui/Skeleton.jsx';
import { useToast } from '../components/ui/Toast.jsx';
import { currentMonth, formatINR, percent } from '../utils/format';

const FILTERS = {
  all: () => true,
  empty: (room) => room.empty > 0,
  full: (room) => room.empty === 0,
  pending: (room) => room.pending_count > 0,
};

const FILTER_LABELS = {
  all: 'rooms.filters.all',
  empty: 'rooms.filters.vacant',
  full: 'rooms.filters.full',
  pending: 'rooms.filters.rentDue',
};

export default function Rooms() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { path } = useHostel();
  const toast = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  // Month lives in the URL (?month=2026-12) so it is kept when coming back from Room Details
  const month = searchParams.get('month') || currentMonth();

  const [rooms, setRooms] = useState(null);
  const [error, setError] = useState('');
  const [filter, setFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [editing, setEditing] = useState(null); // null = closed, {} = new room, room = edit

  async function loadRooms() {
    try {
      const res = await api.get('/rooms', { params: { month } });
      setRooms(res.data.rooms);
      setError('');
    } catch (err) {
      setError(getErrorMessage(err));
    }
  }

  useEffect(() => {
    loadRooms();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [month]);

  async function handleDelete(room) {
    if (room.filled > 0) {
      toast.error(t('errors.ROOM_HAS_RESIDENTS'));
      return;
    }
    if (!window.confirm(t('rooms.deleteConfirm', { room: room.room_no }))) return;
    try {
      await api.delete(`/rooms/${room.id}`);
      toast.success(t('rooms.toast.deleted', { room: room.room_no }));
      loadRooms();
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  }

  const list = rooms || [];
  const totals = list.reduce(
    (sum, r) => ({ beds: sum.beds + r.capacity, filled: sum.filled + r.filled, empty: sum.empty + r.empty }),
    { beds: 0, filled: 0, empty: 0 }
  );
  const term = search.trim().toLowerCase();
  const searched = list.filter((r) => !term || r.room_no.toLowerCase().includes(term));
  const chipOptions = Object.keys(FILTERS).map((value) => ({
    value,
    label: t(FILTER_LABELS[value]),
    count: searched.filter(FILTERS[value]).length,
  }));
  const visible = searched.filter(FILTERS[filter]);

  return (
    <div className="page">
      <PageHeader
        title={t('rooms.title')}
        count={rooms ? rooms.length : undefined}
        actions={
          <Button icon={Plus} onClick={() => setEditing({})}>
            {t('rooms.add')}
          </Button>
        }
      />

      <div className="toolbar">
        <MonthPicker value={month} onChange={(m) => setSearchParams({ month: m }, { replace: true })} />
      </div>

      <Alert>{error}</Alert>

      {!rooms && !error && (
        <>
          <SkeletonStats />
          <SkeletonGrid count={6} columns="cards-4" />
        </>
      )}

      {rooms && rooms.length === 0 && (
        <EmptyState
          icon={DoorOpen}
          title={t('rooms.empty.title')}
          text={t('rooms.empty.text')}
          action={
            <Button icon={Plus} onClick={() => setEditing({})}>
              {t('rooms.add')}
            </Button>
          }
        />
      )}

      {rooms && rooms.length > 0 && (
        <>
          <div className="grid stats">
            <StatCard icon={DoorOpen} label={t('rooms.stats.rooms')} value={rooms.length} tone="primary" />
            <StatCard icon={BedDouble} label={t('rooms.stats.beds')} value={totals.beds} tone="neutral" />
            <StatCard icon={Users} label={t('rooms.stats.occupied')} value={totals.filled} tone="success" />
            <StatCard icon={BedSingle} label={t('rooms.stats.vacant')} value={totals.empty} tone="warning" />
          </div>

          <div className="filter-bar">
            <FilterChips options={chipOptions} value={filter} onChange={setFilter} label={t('rooms.filters.label')} />
            <SearchInput value={search} onChange={setSearch} placeholder={t('rooms.search')} />
          </div>

          {visible.length === 0 ? (
            <EmptyState icon={DoorOpen} title={t('rooms.noMatch.title')} text={t('rooms.noMatch.text')} />
          ) : (
            <div className="grid cards-4">
              {visible.map((room) => (
                <RoomCard
                  key={room.id}
                  room={room}
                  onOpen={() => navigate(path(`/rooms/${room.id}?month=${month}`))}
                  onEdit={() => setEditing(room)}
                  onDelete={() => handleDelete(room)}
                />
              ))}
            </div>
          )}
        </>
      )}

      {editing && (
        <RoomFormModal
          room={editing}
          onClose={() => setEditing(null)}
          onSaved={(text) => {
            setEditing(null);
            toast.success(text);
            loadRooms();
          }}
        />
      )}
    </div>
  );
}

// "Floor 3 · 4 sharing" (or "No floor · 4 sharing")
export function roomMeta(room, t) {
  const floor =
    room.floor !== null && room.floor !== undefined ? t('rooms.card.floor', { floor: room.floor }) : t('rooms.card.noFloor');
  return `${floor} · ${t('rooms.card.sharing', { count: room.capacity })}`;
}

function RoomCard({ room, onOpen, onEdit, onDelete }) {
  const { t } = useTranslation();
  return (
    <Card onClick={onOpen} className="room-card" aria-label={t('common.roomNo', { room: room.room_no })}>
      <div className="row between start gap-8">
        <div className="row gap-12 min-0">
          <span className="room-icon">
            <DoorOpen size={22} aria-hidden="true" />
          </span>
          <div className="min-0">
            <div className="room-no">{room.room_no}</div>
            <div className="muted small">{roomMeta(room, t)}</div>
          </div>
        </div>
        <CardMenu
          label={t('rooms.card.actions', { room: room.room_no })}
          items={[
            { label: t('common.edit'), icon: Pencil, onClick: onEdit },
            { label: t('common.delete'), icon: Trash2, onClick: onDelete, danger: true },
          ]}
        />
      </div>

      <div className="room-rent">
        {formatINR(room.rent_per_bed)} <span className="muted small">{t('rooms.card.perBed')}</span>
      </div>

      <div className="stack gap-8">
        <div className="row between gap-8 wrap">
          <BedDots filled={room.filled} capacity={room.capacity} />
          <span className="small strong">{t('rooms.card.occupied', { filled: room.filled, total: room.capacity })}</span>
        </div>
        <ProgressBar
          value={percent(room.filled, room.capacity)}
          tone={room.empty === 0 ? 'danger' : 'primary'}
          label={t('rooms.card.bedsLabel')}
        />
      </div>

      <div className="card-footer">
        <RoomStatus room={room} />
        <RentLine room={room} />
      </div>
    </Card>
  );
}

// "Full" (red) or "2 vacant" (green)
function RoomStatus({ room }) {
  const { t } = useTranslation();
  if (room.empty === 0) return <Badge tone="danger">{t('rooms.card.full')}</Badge>;
  return <Badge tone="success">{t('rooms.card.vacant', { count: room.empty })}</Badge>;
}

// One rent line for the month. Nothing when the room is empty.
//   all paid -> green "Rent: all paid"; some unpaid -> orange "Rent: 0 of 2 paid"; none -> grey "Rent not generated"
export function RentLine({ room }) {
  const { t } = useTranslation();
  if (room.filled === 0) return null;
  if (!room.has_payments) return <Badge tone="neutral">{t('rooms.rent.notGenerated')}</Badge>;
  if (room.pending_count === 0) return <Badge tone="success">{t('rooms.rent.allPaid')}</Badge>;
  return (
    <Badge tone="warning">
      {t('rooms.rent.somePaid', { paid: room.paid_count, total: room.paid_count + room.pending_count })}
    </Badge>
  );
}

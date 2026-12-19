// Superadmin: all hostels as cards. Manage (open the hostel's pages), Edit, Delete, Add.
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { BedDouble, Building2, LogIn, MapPin, Pencil, Plus, Trash2, Users } from 'lucide-react';
import api, { getErrorMessage } from '../../api/axios';
import DeleteHostelModal from '../../components/admin/DeleteHostelModal.jsx';
import HostelFormModal from '../../components/admin/HostelFormModal.jsx';
import Alert from '../../components/ui/Alert.jsx';
import Avatar from '../../components/ui/Avatar.jsx';
import Button from '../../components/ui/Button.jsx';
import Card from '../../components/ui/Card.jsx';
import CardMenu from '../../components/ui/CardMenu.jsx';
import EmptyState from '../../components/ui/EmptyState.jsx';
import PageHeader from '../../components/ui/PageHeader.jsx';
import ProgressBar from '../../components/ui/ProgressBar.jsx';
import SearchInput from '../../components/ui/SearchInput.jsx';
import { SkeletonGrid } from '../../components/ui/Skeleton.jsx';
import { useToast } from '../../components/ui/Toast.jsx';
import { formatINR, formatMonth, percent } from '../../utils/format';

export default function AdminHostels() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const toast = useToast();
  const [hostels, setHostels] = useState(null);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [editing, setEditing] = useState(null); // null = closed, {} = new, hostel = edit
  const [deleting, setDeleting] = useState(null);

  async function load() {
    try {
      const res = await api.get('/admin/hostels');
      setHostels(res.data);
      setError('');
    } catch (err) {
      setError(getErrorMessage(err));
    }
  }

  useEffect(() => {
    load();
  }, []);

  function done(text) {
    setEditing(null);
    setDeleting(null);
    toast.success(text);
    load();
  }

  const manage = (h) => navigate(`/admin/hostels/${h.id}/dashboard`);

  const list = hostels || [];
  const term = search.trim().toLowerCase();
  const visible = list.filter(
    (h) =>
      !term ||
      h.name.toLowerCase().includes(term) ||
      (h.city || '').toLowerCase().includes(term) ||
      (h.owner.full_name || '').toLowerCase().includes(term)
  );

  return (
    <div className="page">
      <PageHeader
        title={t('sidebar.hostels')}
        count={hostels ? hostels.length : undefined}
        actions={
          <Button icon={Plus} onClick={() => setEditing({})}>
            {t('admin.hostels.add')}
          </Button>
        }
      />

      <Alert>{error}</Alert>

      {!hostels && !error && <SkeletonGrid count={6} columns="cards-3" />}

      {hostels && list.length === 0 && (
        <EmptyState
          icon={Building2}
          title={t('admin.hostels.empty.title')}
          text={t('admin.hostels.empty.text')}
          action={
            <Button icon={Plus} onClick={() => setEditing({})}>
              {t('admin.hostels.add')}
            </Button>
          }
        />
      )}

      {hostels && list.length > 0 && (
        <>
          <SearchInput value={search} onChange={setSearch} placeholder={t('admin.hostels.search')} className="search-wide" />

          {visible.length === 0 ? (
            <EmptyState icon={Building2} title={t('admin.hostels.noMatch')} text={t('admin.tryAnotherSearch')} />
          ) : (
            <div className="grid cards-3">
              {visible.map((h) => (
                <HostelCard
                  key={h.id}
                  hostel={h}
                  onManage={() => manage(h)}
                  onEdit={() => setEditing(h)}
                  onDelete={() => setDeleting(h)}
                />
              ))}
            </div>
          )}
        </>
      )}

      {editing && (
        <HostelFormModal hostel={editing.id ? editing : null} onSaved={done} onClose={() => setEditing(null)} />
      )}
      {deleting && <DeleteHostelModal hostel={deleting} onDeleted={done} onClose={() => setDeleting(null)} />}
    </div>
  );
}

function HostelCard({ hostel: h, onManage, onEdit, onDelete }) {
  const { t } = useTranslation();
  const pct = percent(h.collected, h.due);
  return (
    <Card onClick={onManage} className="hostel-card" aria-label={t('admin.hostels.manageName', { name: h.name })}>
      <div className="row between start gap-8">
        <div className="row gap-12 min-0">
          <span className="room-icon">
            <Building2 size={22} aria-hidden="true" />
          </span>
          <div className="min-0">
            <div className="person-name">{h.name}</div>
            <div className="small muted row gap-6">
              <MapPin size={14} aria-hidden="true" />
              <span className="truncate">{h.city || t('admin.hostels.noCity')}</span>
            </div>
          </div>
        </div>
        <CardMenu
          label={t('residents.actionsFor', { name: h.name })}
          items={[
            { label: t('admin.hostels.manage'), icon: LogIn, onClick: onManage },
            { label: t('common.edit'), icon: Pencil, onClick: onEdit },
            { label: t('common.delete'), icon: Trash2, onClick: onDelete, danger: true },
          ]}
        />
      </div>

      <div className="row gap-8 min-0">
        <Avatar name={h.owner.full_name} size="sm" />
        <div className="min-0">
          <div className="small strong truncate">{h.owner.full_name}</div>
          <div className="small muted truncate">{h.owner.email}</div>
        </div>
      </div>

      <div className="row gap-16 wrap small">
        <span className="row gap-6">
          <BedDouble size={16} aria-hidden="true" className="muted" />
          <strong>
            {h.filled} / {h.beds}
          </strong>
          <span className="muted">{t('admin.hostels.bedsOccupied')}</span>
        </span>
        <span className="row gap-6">
          <Users size={16} aria-hidden="true" className="muted" />
          <strong>{h.active_residents}</strong>
          <span className="muted">{t('admin.hostels.residents')}</span>
        </span>
      </div>

      <div className="stack gap-8">
        <div className="row between gap-8 small wrap">
          <span className="muted">{formatMonth(h.month)}</span>
          <span className="muted">{h.due > 0 ? t('dashboard.collectedPct', { pct }) : t('rooms.rent.notGenerated')}</span>
        </div>
        <ProgressBar value={pct} tone="success" label={t('admin.hostels.collectedFor', { name: h.name })} />
      </div>

      <div className="money-row two">
        <div>
          <div className="mini-label">{t('common.money.collected')}</div>
          <div className="strong text-success">{formatINR(h.collected)}</div>
        </div>
        <div>
          <div className="mini-label">{t('common.money.balance')}</div>
          <div className={`strong ${h.pending > 0 ? 'text-danger' : ''}`}>{formatINR(h.pending)}</div>
        </div>
      </div>
    </Card>
  );
}

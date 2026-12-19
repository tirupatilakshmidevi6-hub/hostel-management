// One account: profile, hostel (Manage / Create), and actions:
// Edit details, Approve / Block / Unblock, Set new password, Make superadmin / owner, Delete.
// Block, role change and delete are hidden on your own account.
import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  ArrowLeft,
  BedDouble,
  Building2,
  CalendarDays,
  CircleCheck,
  DoorOpen,
  KeyRound,
  LogIn,
  Mail,
  MapPin,
  Pencil,
  Phone,
  Plus,
  ShieldCheck,
  Trash2,
  UserRound,
  Users,
  Wallet,
} from 'lucide-react';
import api, { getErrorMessage } from '../../api/axios';
import { useAuth } from '../../context/AuthContext.jsx';
import DeleteOwnerModal from '../../components/admin/DeleteOwnerModal.jsx';
import HostelFormModal from '../../components/admin/HostelFormModal.jsx';
import OwnerFormModal from '../../components/admin/OwnerFormModal.jsx';
import OwnerStatusButtons from '../../components/admin/OwnerStatusButtons.jsx';
import SetPasswordModal from '../../components/admin/SetPasswordModal.jsx';
import Alert from '../../components/ui/Alert.jsx';
import Avatar from '../../components/ui/Avatar.jsx';
import Button from '../../components/ui/Button.jsx';
import Card from '../../components/ui/Card.jsx';
import ConfirmModal from '../../components/ui/ConfirmModal.jsx';
import EmptyState from '../../components/ui/EmptyState.jsx';
import StatCard from '../../components/ui/StatCard.jsx';
import { Skeleton, SkeletonStats } from '../../components/ui/Skeleton.jsx';
import { useToast } from '../../components/ui/Toast.jsx';
import { formatDate, formatINR, formatMonth } from '../../utils/format';
import { AccountBadges } from './AdminOwners.jsx';

export default function AdminOwnerDetail() {
  const { t } = useTranslation();
  const { id } = useParams();
  const navigate = useNavigate();
  const toast = useToast();
  const { profile: me, refreshMe } = useAuth();
  const [data, setData] = useState(null); // { owner, hostel }
  const [error, setError] = useState('');
  // Which dialog is open: 'edit' | 'password' | 'role' | 'delete' | 'hostel' | null
  const [dialog, setDialog] = useState(null);

  async function load() {
    try {
      const res = await api.get(`/admin/owners/${id}`);
      setData(res.data);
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
    setDialog(null);
    toast.success(text);
    load();
  }

  const backLink = (
    <Link className="back-link" to="/admin/owners">
      <ArrowLeft size={18} /> {t('sidebar.owners')}
    </Link>
  );

  if (error && !data) {
    return (
      <div className="page">
        {backLink}
        <Alert>{error}</Alert>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="page">
        {backLink}
        <div className="card row gap-16" role="status" aria-label={t('common.loading')}>
          <Skeleton width={64} height={64} radius="50%" />
          <div className="stack gap-8 grow">
            <Skeleton width="40%" height={22} />
            <Skeleton width="60%" height={14} />
          </div>
        </div>
        <SkeletonStats />
      </div>
    );
  }

  const { owner, hostel } = data;
  const isMe = owner.id === me?.id;
  const isSuperadmin = owner.role === 'superadmin';
  const name = owner.full_name;

  return (
    <div className="page">
      {backLink}

      <Card className="profile-hero">
        <div className="row gap-16 start min-0">
          <Avatar name={owner.full_name} size="lg" />
          <div className="stack gap-8 min-0">
            <div className="row gap-8 wrap">
              <h1 className="profile-name">{owner.full_name}</h1>
              <AccountBadges owner={owner} isMe={isMe} />
            </div>
            <div className="row gap-12 wrap small muted">
              {owner.email && (
                <a className="phone-link" href={`mailto:${owner.email}`}>
                  <Mail size={14} aria-hidden="true" /> {owner.email}
                </a>
              )}
              {owner.phone && (
                <a className="phone-link" href={`tel:${owner.phone}`}>
                  <Phone size={14} aria-hidden="true" /> {owner.phone}
                </a>
              )}
              <span className="row gap-6">
                <CalendarDays size={14} aria-hidden="true" /> {t('common.joined', { date: formatDate(owner.created_at) })}
              </span>
            </div>
          </div>
        </div>

        <div className="detail-actions">
          <Button variant="secondary" icon={Pencil} onClick={() => setDialog('edit')}>
            {t('admin.ownerForm.editTitle')}
          </Button>
          <Button variant="secondary" icon={KeyRound} onClick={() => setDialog('password')}>
            {t('admin.password.title')}
          </Button>
          {!isMe && (isSuperadmin || owner.status === 'approved') && (
            <Button variant="secondary" icon={isSuperadmin ? UserRound : ShieldCheck} onClick={() => setDialog('role')}>
              {isSuperadmin ? t('admin.role.makeOwner') : t('admin.role.makeSuperadmin')}
            </Button>
          )}
          <OwnerStatusButtons owner={owner} onChanged={load} size="md" />
          {!isMe && !isSuperadmin && (
            <Button variant="danger" icon={Trash2} onClick={() => setDialog('delete')}>
              {t('admin.deleteOwner.confirm')}
            </Button>
          )}
        </div>
        {!isMe && isSuperadmin && <p className="small muted">{t('errors.MAKE_OWNER_FIRST')}</p>}
        {!isMe && !isSuperadmin && owner.status !== 'approved' && (
          <p className="small muted">{t('errors.APPROVE_FIRST')}</p>
        )}
      </Card>

      <h2 className="section-title">{t('admin.ownerDetail.hostel')}</h2>
      {hostel ? (
        <>
          <Card className="stack gap-16">
            <div className="row between wrap gap-12">
              <div className="row gap-12 min-0">
                <span className="room-icon">
                  <Building2 size={22} aria-hidden="true" />
                </span>
                <div className="min-0">
                  <div className="person-name">{hostel.name}</div>
                  <div className="small muted row gap-6">
                    <MapPin size={14} aria-hidden="true" />
                    <span className="break">
                      {[hostel.address, hostel.city].filter(Boolean).join(', ') || t('admin.ownerDetail.noAddress')}
                    </span>
                  </div>
                </div>
              </div>
              <Button icon={LogIn} to={`/admin/hostels/${hostel.id}/dashboard`}>
                {t('admin.ownerDetail.manageHostel')}
              </Button>
            </div>
            <div className="row gap-16 wrap small muted">
              <span className="row gap-6">
                <Phone size={14} aria-hidden="true" /> {hostel.phone || '-'}
              </span>
              <span className="row gap-6">
                <CalendarDays size={14} aria-hidden="true" />{' '}
                {t('admin.ownerDetail.created', { date: formatDate(hostel.created_at) })}
              </span>
            </div>
          </Card>

          <h2 className="section-title">{t('admin.ownerDetail.numbers', { month: formatMonth(hostel.month) })}</h2>
          <div className="grid stats">
            <StatCard icon={DoorOpen} label={t('rooms.stats.rooms')} value={hostel.rooms} tone="primary" />
            <StatCard
              icon={BedDouble}
              label={t('rooms.stats.occupied')}
              value={`${hostel.filled} / ${hostel.beds}`}
              tone="neutral"
            />
            <StatCard icon={CircleCheck} label={t('common.money.collected')} value={formatINR(hostel.collected)} tone="success" />
            <StatCard icon={Wallet} label={t('common.money.balance')} value={formatINR(hostel.pending)} tone="danger" />
          </div>
          <p className="small muted row gap-6">
            <Users size={14} aria-hidden="true" />{' '}
            {t('admin.ownerDetail.activeResidents', { count: hostel.active_residents })}
          </p>
        </>
      ) : (
        <EmptyState
          icon={Building2}
          title={t('admin.ownerDetail.noHostel.title')}
          text={isSuperadmin ? t('admin.ownerDetail.noHostel.superadmin') : t('admin.ownerDetail.noHostel.owner')}
          action={
            isSuperadmin ? null : (
              <Button icon={Plus} onClick={() => setDialog('hostel')}>
                {t('admin.hostelForm.create')}
              </Button>
            )
          }
        />
      )}

      {dialog === 'edit' && (
        <OwnerFormModal
          owner={owner}
          onClose={() => setDialog(null)}
          onSaved={(text) => {
            if (isMe) refreshMe();
            done(text);
          }}
        />
      )}
      {dialog === 'password' && <SetPasswordModal owner={owner} onSaved={done} onClose={() => setDialog(null)} />}
      {dialog === 'hostel' && (
        <HostelFormModal hostel={null} ownerId={owner.id} onSaved={done} onClose={() => setDialog(null)} />
      )}
      {dialog === 'role' && (
        <ConfirmModal
          title={isSuperadmin ? t('admin.role.toOwnerTitle', { name }) : t('admin.role.toSuperadminTitle', { name })}
          message={isSuperadmin ? t('admin.role.toOwnerText', { name }) : t('admin.role.toSuperadminText', { name })}
          confirmLabel={isSuperadmin ? t('admin.role.makeOwner') : t('admin.role.makeSuperadmin')}
          onClose={() => setDialog(null)}
          onConfirm={async () => {
            await api.patch(`/admin/owners/${owner.id}/role`, {
              role: isSuperadmin ? 'owner' : 'superadmin',
            });
            done(isSuperadmin ? t('admin.toast.nowOwner', { name }) : t('admin.toast.nowSuperadmin', { name }));
          }}
        />
      )}
      {dialog === 'delete' && (
        <DeleteOwnerModal
          owner={owner}
          hostel={hostel}
          onClose={() => setDialog(null)}
          onDeleted={(text) => {
            toast.success(text);
            navigate('/admin/owners', { replace: true });
          }}
        />
      )}
    </div>
  );
}

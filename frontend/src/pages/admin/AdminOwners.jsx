// All accounts: status chips with counts, search, Add owner. Table on desktop, cards on mobile.
import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Building2, CalendarDays, Mail, Phone, Plus, ShieldCheck, Users } from 'lucide-react';
import api, { getErrorMessage } from '../../api/axios';
import { useAuth } from '../../context/AuthContext.jsx';
import OwnerFormModal from '../../components/admin/OwnerFormModal.jsx';
import OwnerStatusButtons from '../../components/admin/OwnerStatusButtons.jsx';
import Alert from '../../components/ui/Alert.jsx';
import Avatar from '../../components/ui/Avatar.jsx';
import Badge, { StatusBadge } from '../../components/ui/Badge.jsx';
import Button from '../../components/ui/Button.jsx';
import Card from '../../components/ui/Card.jsx';
import EmptyState from '../../components/ui/EmptyState.jsx';
import FilterChips from '../../components/ui/FilterChips.jsx';
import PageHeader from '../../components/ui/PageHeader.jsx';
import SearchInput from '../../components/ui/SearchInput.jsx';
import { SkeletonGrid } from '../../components/ui/Skeleton.jsx';
import { useToast } from '../../components/ui/Toast.jsx';
import { formatDate } from '../../utils/format';

const STATUSES = ['all', 'pending', 'approved', 'blocked'];

// Status badge + "Superadmin" / "You" badges
export function AccountBadges({ owner, isMe }) {
  const { t } = useTranslation();
  return (
    <span className="row gap-6 wrap">
      <StatusBadge status={owner.status} kind="account" />
      {owner.role === 'superadmin' && (
        <Badge tone="primary" icon={ShieldCheck}>
          {t('common.roles.superadmin')}
        </Badge>
      )}
      {isMe && <Badge tone="neutral">{t('admin.owners.you')}</Badge>}
    </span>
  );
}

export default function AdminOwners() {
  const { t } = useTranslation();
  const { profile } = useAuth();
  const toast = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const status = STATUSES.includes(searchParams.get('status')) ? searchParams.get('status') : 'all';

  const [owners, setOwners] = useState(null);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [adding, setAdding] = useState(false);

  async function loadOwners() {
    try {
      // Load every account once; chips, counts and search work on this list
      const res = await api.get('/admin/owners');
      setOwners(res.data);
      setError('');
    } catch (err) {
      setError(getErrorMessage(err));
    }
  }

  useEffect(() => {
    loadOwners();
  }, []);

  const list = owners || [];
  const term = search.trim().toLowerCase();
  const matching = list.filter(
    (o) => !term || (o.full_name || '').toLowerCase().includes(term) || (o.email || '').toLowerCase().includes(term)
  );
  const chipOptions = STATUSES.map((s) => ({
    value: s,
    label: t(`admin.owners.filters.${s}`),
    count: s === 'all' ? matching.length : matching.filter((o) => o.status === s).length,
  }));
  const visible = matching.filter((o) => status === 'all' || o.status === status);

  return (
    <div className="page">
      <PageHeader
        title={t('sidebar.owners')}
        count={owners ? owners.length : undefined}
        actions={
          <Button icon={Plus} onClick={() => setAdding(true)}>
            {t('admin.owners.add')}
          </Button>
        }
      />

      <Alert>{error}</Alert>

      {!owners && !error && <SkeletonGrid count={4} columns="cards-2" />}

      {owners && (
        <>
          <div className="filter-bar">
            <FilterChips
              options={chipOptions}
              value={status}
              onChange={(s) => setSearchParams(s === 'all' ? {} : { status: s }, { replace: true })}
              label={t('residents.filterStatus')}
            />
            <SearchInput value={search} onChange={setSearch} placeholder={t('admin.owners.search')} />
          </div>

          {visible.length === 0 ? (
            <EmptyState
              icon={Users}
              title={list.length === 0 ? t('admin.owners.empty.title') : t('admin.owners.noMatch')}
              text={list.length === 0 ? t('admin.owners.empty.text') : t('rooms.noMatch.text')}
              action={
                list.length === 0 ? (
                  <Button icon={Plus} onClick={() => setAdding(true)}>
                    {t('admin.owners.add')}
                  </Button>
                ) : null
              }
            />
          ) : (
            <>
              {/* Desktop: table */}
              <div className="card table-card desktop-only">
                <table className="table">
                  <thead>
                    <tr>
                      <th>{t('admin.owners.table.owner')}</th>
                      <th>{t('common.phone')}</th>
                      <th>{t('admin.owners.table.hostel')}</th>
                      <th>{t('admin.ownerForm.status')}</th>
                      <th>{t('admin.owners.table.joined')}</th>
                      <th>{t('admin.owners.table.actions')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {visible.map((o) => (
                      <tr key={o.id}>
                        <td>
                          <div className="row gap-12">
                            <Avatar name={o.full_name} size="sm" />
                            <div className="min-0">
                              <Link className="name-link" to={`/admin/owners/${o.id}`}>
                                {o.full_name}
                              </Link>
                              <div className="small muted truncate">{o.email || '-'}</div>
                            </div>
                          </div>
                        </td>
                        <td>{o.phone || '-'}</td>
                        <td>
                          {o.hostel_id ? (
                            <Link to={`/admin/hostels/${o.hostel_id}/dashboard`}>{o.hostel_name}</Link>
                          ) : (
                            <span className="muted">{t('admin.owners.notCreated')}</span>
                          )}
                        </td>
                        <td>
                          <AccountBadges owner={o} isMe={o.id === profile?.id} />
                        </td>
                        <td className="nowrap">{formatDate(o.created_at)}</td>
                        <td>
                          <OwnerStatusButtons owner={o} onChanged={loadOwners} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Mobile: cards */}
              <div className="grid cards-2 mobile-only">
                {visible.map((o) => (
                  <Card key={o.id} className="person-card">
                    <div className="row between start gap-8">
                      <div className="row gap-12 min-0">
                        <Avatar name={o.full_name} />
                        <div className="min-0">
                          <Link className="person-name name-link" to={`/admin/owners/${o.id}`}>
                            {o.full_name}
                          </Link>
                          <div className="small muted row gap-6">
                            <Mail size={14} aria-hidden="true" />
                            <span className="truncate">{o.email || '-'}</span>
                          </div>
                        </div>
                      </div>
                    </div>
                    <AccountBadges owner={o} isMe={o.id === profile?.id} />
                    <div className="stack gap-4 small muted">
                      <span className="row gap-6">
                        <Phone size={14} aria-hidden="true" /> {o.phone || '-'}
                      </span>
                      <span className="row gap-6">
                        <Building2 size={14} aria-hidden="true" /> {o.hostel_name || t('admin.owners.hostelNotCreated')}
                      </span>
                      <span className="row gap-6">
                        <CalendarDays size={14} aria-hidden="true" />{' '}
                        {t('common.joined', { date: formatDate(o.created_at) })}
                      </span>
                    </div>
                    <OwnerStatusButtons owner={o} onChanged={loadOwners} />
                  </Card>
                ))}
              </div>
            </>
          )}
        </>
      )}

      {adding && (
        <OwnerFormModal
          owner={null}
          onClose={() => setAdding(false)}
          onSaved={(text) => {
            setAdding(false);
            toast.success(text);
            loadOwners();
          }}
        />
      )}
    </div>
  );
}

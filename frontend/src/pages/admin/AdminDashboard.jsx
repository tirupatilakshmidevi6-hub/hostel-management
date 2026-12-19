// Superadmin home: totals across all hostels, this month's money, hostels and pending approvals.
import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  ArrowRight,
  BedDouble,
  Building2,
  CalendarDays,
  CircleCheck,
  Hourglass,
  IndianRupee,
  Mail,
  Users,
  UserCheck,
} from 'lucide-react';
import api, { getErrorMessage } from '../../api/axios';
import OwnerStatusButtons from '../../components/admin/OwnerStatusButtons.jsx';
import Alert from '../../components/ui/Alert.jsx';
import Avatar from '../../components/ui/Avatar.jsx';
import Button from '../../components/ui/Button.jsx';
import Card from '../../components/ui/Card.jsx';
import EmptyState from '../../components/ui/EmptyState.jsx';
import PageHeader from '../../components/ui/PageHeader.jsx';
import ProgressBar from '../../components/ui/ProgressBar.jsx';
import StatCard from '../../components/ui/StatCard.jsx';
import { Skeleton, SkeletonGrid, SkeletonStats } from '../../components/ui/Skeleton.jsx';
import { formatDate, formatINR, formatLongDate, formatMonth, percent } from '../../utils/format';

export default function AdminDashboard() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [data, setData] = useState(null); // { stats, hostels, pending }
  const [error, setError] = useState('');

  async function load() {
    try {
      const [stats, hostels, pending] = await Promise.all([
        api.get('/admin/stats'),
        api.get('/admin/hostels'),
        api.get('/admin/owners', { params: { status: 'pending' } }),
      ]);
      setData({ stats: stats.data, hostels: hostels.data, pending: pending.data });
      setError('');
    } catch (err) {
      setError(getErrorMessage(err));
    }
  }

  useEffect(() => {
    load();
  }, []);

  const stats = data?.stats;
  const collectedPct = stats ? percent(stats.total_collected, stats.total_due) : 0;

  return (
    <div className="page">
      <PageHeader title={t('admin.dashboard.title')} subtitle={formatLongDate()} />

      <Alert>{error}</Alert>

      {!data && !error && (
        <>
          <SkeletonStats count={6} />
          <div className="card stack gap-12">
            <Skeleton width={200} height={18} />
            <Skeleton height={10} />
          </div>
          <SkeletonGrid count={3} columns="cards-3" lines={2} />
        </>
      )}

      {data && (
        <>
          <div className="grid stats stats-6">
            <StatCard icon={Building2} label={t('admin.dashboard.hostels')} value={stats.total_hostels} tone="primary" />
            <StatCard icon={Users} label={t('admin.dashboard.owners')} value={stats.total_owners} tone="neutral" />
            <StatCard icon={Hourglass} label={t('admin.dashboard.pending')} value={stats.pending} tone="warning" />
            <StatCard icon={BedDouble} label={t('dashboard.stats.beds')} value={stats.total_beds} tone="primary" />
            <StatCard icon={UserCheck} label={t('dashboard.stats.occupied')} value={stats.filled_beds} tone="success" />
            <StatCard icon={CircleCheck} label={t('dashboard.stats.residents')} value={stats.total_residents} tone="success" />
          </div>

          <Card className="month-card">
            <div className="row between wrap gap-8">
              <h2 className="card-title">
                <IndianRupee size={18} aria-hidden="true" />{' '}
                {t('admin.dashboard.thisMonth', { month: formatMonth(stats.month) })}
              </h2>
              <span className="muted small">{t('dashboard.collectedPct', { pct: collectedPct })}</span>
            </div>
            <div className="money-grid">
              <div>
                <div className="mini-label">{t('common.money.due')}</div>
                <div className="money-big">{formatINR(stats.total_due)}</div>
              </div>
              <div>
                <div className="mini-label">{t('common.money.collected')}</div>
                <div className="money-big text-success">{formatINR(stats.total_collected)}</div>
              </div>
              <div>
                <div className="mini-label">{t('common.money.balance')}</div>
                <div className="money-big text-danger">{formatINR(stats.total_pending)}</div>
              </div>
            </div>
            <ProgressBar value={collectedPct} tone="success" label={t('dashboard.collectedLabel')} />
          </Card>

          <div className="section-head">
            <h2 className="section-title">{t('sidebar.hostels')}</h2>
            {data.hostels.length > 0 && (
              <Link className="text-link inline-icon-link" to="/admin/hostels">
                {t('common.viewAll')} <ArrowRight size={16} />
              </Link>
            )}
          </div>
          {data.hostels.length === 0 ? (
            <EmptyState
              icon={Building2}
              title={t('admin.hostels.empty.title')}
              text={t('admin.hostels.empty.text')}
              action={
                <Button to="/admin/hostels" icon={Building2}>
                  {t('admin.dashboard.goToHostels')}
                </Button>
              }
            />
          ) : (
            <div className="grid cards-3">
              {data.hostels.map((h) => {
                const pct = percent(h.collected, h.due);
                return (
                  <Card
                    key={h.id}
                    className="mini-hostel-card"
                    onClick={() => navigate(`/admin/hostels/${h.id}/dashboard`)}
                    aria-label={t('admin.hostels.manageName', { name: h.name })}
                  >
                    <div className="row between gap-8">
                      <div className="min-0">
                        <div className="person-name">{h.name}</div>
                        <div className="small muted truncate">{h.owner.full_name}</div>
                      </div>
                      <span className="strong small nowrap">{pct}%</span>
                    </div>
                    <ProgressBar value={pct} tone="success" label={t('admin.hostels.collectedFor', { name: h.name })} />
                    <div className="row between gap-8 small wrap">
                      <span className="muted">
                        {h.due > 0 ? t('dashboard.collectedPct', { pct }) : t('rooms.rent.notGenerated')}
                      </span>
                      <span className={h.pending > 0 ? 'text-danger strong' : 'muted'}>
                        {t('admin.hostels.balance', { amount: formatINR(h.pending) })}
                      </span>
                    </div>
                  </Card>
                );
              })}
            </div>
          )}

          <div className="section-head">
            <h2 className="section-title">{t('admin.dashboard.pending')}</h2>
            {data.pending.length > 0 && (
              <Link className="text-link inline-icon-link" to="/admin/owners?status=pending">
                {t('common.viewAll')} <ArrowRight size={16} />
              </Link>
            )}
          </div>
          {data.pending.length === 0 ? (
            <EmptyState
              icon={UserCheck}
              title={t('admin.dashboard.noPending.title')}
              text={t('admin.dashboard.noPending.text')}
            />
          ) : (
            <div className="grid cards-2">
              {data.pending.map((o) => (
                <Card key={o.id} className="person-card">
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
                  <div className="row between gap-8 wrap">
                    <span className="small muted row gap-6">
                      <CalendarDays size={14} aria-hidden="true" />{' '}
                      {t('admin.owners.signedUp', { date: formatDate(o.created_at) })}
                    </span>
                    <OwnerStatusButtons owner={o} onChanged={load} />
                  </div>
                </Card>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}

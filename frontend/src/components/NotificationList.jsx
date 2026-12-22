// List of the user's notifications, used in the bell dropdown (desktop) and on /notifications (phone).
//   - icon per type, text in the app language, "2 hours ago", unread dot + light blue background
//   - tap: mark as read and open its page
//   - "Mark all as read", three-dot menu -> Delete, "Load more" for older ones
// The list is loaded fresh every time it is shown.
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  Ban,
  BellOff,
  CheckCheck,
  CircleCheck,
  Receipt,
  ShieldCheck,
  Trash2,
  UserPlus,
  Wallet,
} from 'lucide-react';
import api, { getErrorMessage } from '../api/axios';
import { useNotifications } from '../context/NotificationContext.jsx';
import Alert from './ui/Alert.jsx';
import Button from './ui/Button.jsx';
import CardMenu from './ui/CardMenu.jsx';
import { Skeleton } from './ui/Skeleton.jsx';
import { useToast } from './ui/Toast.jsx';
import { formatINR, formatMonth, formatTimeAgo } from '../utils/format';

const PAGE_SIZE = 20;

// Icon + colour per notification type
const LOOKS = {
  RENT_DUE_REMINDER: { icon: Wallet, tone: 'danger' },
  RENT_NOT_GENERATED: { icon: Receipt, tone: 'warning' },
  ACCOUNT_APPROVED: { icon: CircleCheck, tone: 'success' },
  ACCOUNT_BLOCKED: { icon: Ban, tone: 'danger' },
  CHANGED_BY_ADMIN: { icon: ShieldCheck, tone: 'primary' },
  NEW_OWNER_SIGNUP: { icon: UserPlus, tone: 'primary' },
};

// Translated text for one notification (type + params from the server)
export function notificationText(t, n) {
  const p = n.params || {};
  switch (n.type) {
    case 'RENT_DUE_REMINDER':
      return t('notifications.types.RENT_DUE_REMINDER', {
        count: Number(p.count) || 0,
        month: formatMonth(p.month),
        amount: formatINR(p.amount),
      });
    case 'RENT_NOT_GENERATED':
      return t('notifications.types.RENT_NOT_GENERATED', { month: formatMonth(p.month) });
    case 'CHANGED_BY_ADMIN': {
      const action = ['add', 'edit', 'delete'].includes(p.action) ? p.action : 'edit';
      return t(`notifications.types.CHANGED_BY_ADMIN_${action}`, { area: t(`notifications.areas.${p.area}`) });
    }
    case 'NEW_OWNER_SIGNUP':
      return t('notifications.types.NEW_OWNER_SIGNUP', { name: p.name || '' });
    case 'ACCOUNT_APPROVED':
    case 'ACCOUNT_BLOCKED':
      return t(`notifications.types.${n.type}`);
    default:
      return t('notifications.types.UNKNOWN');
  }
}

// variant = 'panel' (dropdown, with its own title) | 'page'
// onOpen() is called after a notification is opened (the dropdown closes itself)
export default function NotificationList({ variant = 'page', onOpen }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const toast = useToast();
  const { unread, setUnread, refresh } = useNotifications();
  const [items, setItems] = useState(null);
  const [hasMore, setHasMore] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState('');

  async function load(before) {
    const params = { limit: PAGE_SIZE };
    if (before) params.before = before;
    const res = await api.get('/notifications', { params });
    setHasMore(res.data.has_more);
    return res.data.notifications;
  }

  useEffect(() => {
    load()
      .then((list) => {
        setItems(list);
        setError('');
      })
      .catch((err) => setError(getErrorMessage(err)));
    refresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function loadMore() {
    setLoadingMore(true);
    try {
      const older = await load(items[items.length - 1].id);
      setItems((list) => [...list, ...older]);
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setLoadingMore(false);
    }
  }

  async function open(n) {
    if (!n.is_read) {
      setItems((list) => list.map((x) => (x.id === n.id ? { ...x, is_read: true } : x)));
      setUnread((c) => Math.max(0, c - 1));
      api.patch(`/notifications/${n.id}/read`).catch(() => refresh());
    }
    onOpen?.();
    if (n.link) navigate(n.link);
  }

  async function markAllRead() {
    try {
      await api.patch('/notifications/read-all');
      setItems((list) => list.map((x) => ({ ...x, is_read: true })));
      setUnread(0);
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  }

  async function remove(n) {
    try {
      await api.delete(`/notifications/${n.id}`);
      setItems((list) => list.filter((x) => x.id !== n.id));
      if (!n.is_read) setUnread((c) => Math.max(0, c - 1));
      toast.success(t('notifications.deleted'));
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  }

  const anyUnread = unread > 0 || (items || []).some((x) => !x.is_read);

  return (
    <div className={`notif-list notif-list-${variant}`}>
      <div className="notif-toolbar">
        {variant === 'panel' && <h2 className="notif-panel-title">{t('notifications.title')}</h2>}
        <Button variant="ghost" size="sm" icon={CheckCheck} onClick={markAllRead} disabled={!anyUnread}>
          {t('notifications.markAllRead')}
        </Button>
      </div>

      <Alert>{error}</Alert>

      {!items && !error && (
        <div className="notif-skeleton" role="status" aria-label={t('common.loading')}>
          {[0, 1, 2].map((i) => (
            <div key={i} className="row gap-12">
              <Skeleton width={36} height={36} radius="50%" />
              <div className="stack gap-8 grow">
                <Skeleton width="85%" height={13} />
                <Skeleton width="30%" height={11} />
              </div>
            </div>
          ))}
        </div>
      )}

      {items && items.length === 0 && (
        <div className="notif-empty">
          <span className="empty-icon">
            <BellOff size={24} aria-hidden="true" />
          </span>
          <strong>{t('notifications.empty.title')}</strong>
          <span className="muted small">{t('notifications.empty.text')}</span>
        </div>
      )}

      {items && items.length > 0 && (
        <ul className="notif-items">
          {items.map((n) => {
            const look = LOOKS[n.type] || { icon: ShieldCheck, tone: 'neutral' };
            const Icon = look.icon;
            return (
              <li key={n.id} className={`notif-item ${n.is_read ? '' : 'unread'}`}>
                <button type="button" className="notif-main" onClick={() => open(n)}>
                  <span className={`notif-icon tone-${look.tone}`}>
                    <Icon size={18} aria-hidden="true" />
                  </span>
                  <span className="notif-body">
                    <span className="notif-text">{notificationText(t, n)}</span>
                    <span className="notif-time">
                      {!n.is_read && <span className="sr-only">{t('notifications.unread')} · </span>}
                      {formatTimeAgo(n.created_at)}
                    </span>
                  </span>
                  {!n.is_read && <span className="notif-dot" aria-hidden="true" />}
                </button>
                <CardMenu
                  label={t('notifications.options')}
                  items={[{ label: t('common.delete'), icon: Trash2, danger: true, onClick: () => remove(n) }]}
                />
              </li>
            );
          })}
        </ul>
      )}

      {hasMore && (
        <div className="notif-more">
          <Button variant="secondary" size="sm" onClick={loadMore} loading={loadingMore}>
            {t('notifications.loadMore')}
          </Button>
        </div>
      )}
    </div>
  );
}

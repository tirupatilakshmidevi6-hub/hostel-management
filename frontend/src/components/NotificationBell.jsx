// Bell with the unread count.
//   placement = 'sidebar' (tablet / desktop): opens a dropdown panel with the list
//   placement = 'topbar'  (phone): opens the full page /notifications
import { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Bell } from 'lucide-react';
import { useNotifications } from '../context/NotificationContext.jsx';
import NotificationList from './NotificationList.jsx';

function CountBadge({ count }) {
  if (count <= 0) return null;
  return (
    <span className="bell-count" aria-hidden="true">
      {count > 99 ? '99+' : count}
    </span>
  );
}

export default function NotificationBell({ placement = 'sidebar' }) {
  const { t } = useTranslation();
  const { enabled, unread } = useNotifications();
  const location = useLocation();
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  const label = unread > 0 ? t('notifications.bellUnread', { count: unread }) : t('notifications.title');

  // Close the dropdown on page change, outside click or Escape
  useEffect(() => setOpen(false), [location.pathname, location.search]);
  useEffect(() => {
    if (!open) return undefined;
    const onDown = (e) => {
      if (ref.current && !ref.current.contains(e.target)) setOpen(false);
    };
    const onKey = (e) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  if (!enabled) return null;

  if (placement === 'topbar') {
    return (
      <Link to="/notifications" className="bell-button" aria-label={label} title={t('notifications.title')}>
        <Bell size={22} aria-hidden="true" />
        <CountBadge count={unread} />
      </Link>
    );
  }

  return (
    <div className="bell-wrap" ref={ref}>
      <button
        type="button"
        className={`bell-button ${open ? 'open' : ''}`}
        aria-label={label}
        title={t('notifications.title')}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        <Bell size={20} aria-hidden="true" />
        <CountBadge count={unread} />
      </button>
      {open && (
        <div className="notif-panel" role="dialog" aria-label={t('notifications.title')}>
          <NotificationList variant="panel" onOpen={() => setOpen(false)} />
        </div>
      )}
    </div>
  );
}

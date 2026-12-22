// Top bar on phones (< 768px): app logo + name and the notification bell.
// Hidden on larger screens (the sidebar has the bell there).
import { useTranslation } from 'react-i18next';
import { Building2 } from 'lucide-react';
import NotificationBell from './NotificationBell.jsx';

export default function TopBar() {
  const { t } = useTranslation();
  return (
    <header className="topbar">
      <div className="brand">
        <span className="brand-mark brand-mark-sm">
          <Building2 size={18} aria-hidden="true" />
        </span>
        {t('common.appName')}
      </div>
      <NotificationBell placement="topbar" />
    </header>
  );
}

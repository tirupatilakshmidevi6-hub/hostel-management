// Coloured bar shown while a superadmin manages a hostel: "Managing: <hostel> · Owner: <owner>" + Exit.
import { Trans, useTranslation } from 'react-i18next';
import { Building2, LogOut } from 'lucide-react';
import { useHostel } from '../context/HostelContext.jsx';
import Button from './ui/Button.jsx';
import { Skeleton } from './ui/Skeleton.jsx';

export default function ManageBanner() {
  const { t } = useTranslation();
  const { hostel, error } = useHostel();

  return (
    <div className={`manage-banner ${error ? 'manage-banner-error' : ''}`} role="status">
      <span className="manage-banner-icon">
        <Building2 size={20} aria-hidden="true" />
      </span>
      <div className="manage-banner-text">
        {error ? (
          <strong>{error}</strong>
        ) : hostel ? (
          <>
            <span>
              <Trans i18nKey="admin.manage.managing" values={{ name: hostel.name }} components={{ b: <strong /> }} />
            </span>
            <span className="manage-banner-owner">{t('admin.manage.owner', { name: hostel.owner.full_name })}</span>
          </>
        ) : (
          <Skeleton width={220} height={16} />
        )}
      </div>
      <Button variant="secondary" size="sm" icon={LogOut} to="/admin/hostels">
        {t('admin.manage.exit')}
      </Button>
    </div>
  );
}

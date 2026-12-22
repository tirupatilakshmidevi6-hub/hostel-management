// Notifications page (phones open this from the bell in the top bar; also works on desktop).
import { useTranslation } from 'react-i18next';
import NotificationList from '../components/NotificationList.jsx';
import PageHeader from '../components/ui/PageHeader.jsx';

export default function Notifications() {
  const { t } = useTranslation();
  return (
    <div className="page notifications-page">
      <PageHeader title={t('notifications.title')} />
      <div className="card notif-card">
        <NotificationList variant="page" />
      </div>
    </div>
  );
}

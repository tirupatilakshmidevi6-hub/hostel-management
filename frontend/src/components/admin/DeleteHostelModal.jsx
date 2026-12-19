// Superadmin: delete a hostel and all its data. The user must type the hostel name.
// onDeleted(message) gets a translated success message for the toast.
import { Trans, useTranslation } from 'react-i18next';
import api from '../../api/axios';
import ConfirmModal from '../ui/ConfirmModal.jsx';
import { hostelContents } from '../../utils/format';

export default function DeleteHostelModal({ hostel, onDeleted, onClose }) {
  const { t } = useTranslation();
  return (
    <ConfirmModal
      title={t('admin.deleteHostel.title')}
      danger
      confirmLabel={t('admin.deleteHostel.confirm')}
      confirmText={hostel.name}
      confirmTextLabel={t('admin.deleteHostel.typeName')}
      message={
        <>
          <p>
            <Trans
              i18nKey="admin.deleteHostel.text"
              values={{ name: hostel.name, contents: hostelContents(hostel) }}
              components={{ b: <strong /> }}
            />
          </p>
          <p className="muted small">{t('admin.deleteHostel.ownerKeeps', { name: hostel.owner.full_name })}</p>
        </>
      }
      onClose={onClose}
      onConfirm={async () => {
        await api.delete(`/admin/hostels/${hostel.id}`);
        onDeleted(t('admin.toast.hostelDeleted', { name: hostel.name }));
      }}
    />
  );
}

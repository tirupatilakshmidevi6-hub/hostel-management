// Superadmin: delete an owner's login, profile, hostel and all hostel data. The user must type the owner's email.
// onDeleted(message) gets a translated success message for the toast.
import { Trans, useTranslation } from 'react-i18next';
import api from '../../api/axios';
import ConfirmModal from '../ui/ConfirmModal.jsx';
import { hostelContents } from '../../utils/format';

// hostel = the owner's hostel summary (or null)
export default function DeleteOwnerModal({ owner, hostel, onDeleted, onClose }) {
  const { t } = useTranslation();
  const confirmText = owner.email || owner.full_name;
  return (
    <ConfirmModal
      title={t('admin.deleteOwner.title')}
      danger
      confirmLabel={t('admin.deleteOwner.confirm')}
      confirmText={confirmText}
      confirmTextLabel={owner.email ? t('admin.deleteOwner.typeEmail') : t('admin.deleteOwner.typeName')}
      message={
        <p>
          {hostel ? (
            <Trans
              i18nKey="admin.deleteOwner.textWithHostel"
              values={{ name: owner.full_name, hostel: hostel.name, contents: hostelContents(hostel) }}
              components={{ b: <strong /> }}
            />
          ) : (
            <Trans i18nKey="admin.deleteOwner.text" values={{ name: owner.full_name }} components={{ b: <strong /> }} />
          )}
        </p>
      }
      onClose={onClose}
      onConfirm={async () => {
        await api.delete(`/admin/owners/${owner.id}`);
        onDeleted(t('admin.toast.ownerDeleted', { name: owner.full_name }));
      }}
    />
  );
}

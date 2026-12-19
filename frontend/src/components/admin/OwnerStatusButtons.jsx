// Approve / Block / Unblock buttons for an account, with a confirm dialog for Block.
// Renders nothing for your own account (you cannot change your own status).
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Ban, UserCheck } from 'lucide-react';
import api, { getErrorMessage } from '../../api/axios';
import { useAuth } from '../../context/AuthContext.jsx';
import Button from '../ui/Button.jsx';
import ConfirmModal from '../ui/ConfirmModal.jsx';
import { useToast } from '../ui/Toast.jsx';

export default function OwnerStatusButtons({ owner, onChanged, size = 'sm' }) {
  const { t } = useTranslation();
  const { profile } = useAuth();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [confirmBlock, setConfirmBlock] = useState(false);

  if (!profile || owner.id === profile.id) return null;

  async function save(status) {
    const res = await api.patch(`/admin/owners/${owner.id}/status`, { status });
    toast.success(t(status === 'approved' ? 'admin.toast.approved' : 'admin.toast.blocked', { name: owner.full_name }));
    onChanged?.(res.data.owner);
  }

  async function approve(labelKey) {
    setBusy(true);
    try {
      await save('approved');
    } catch (err) {
      toast.error(t('admin.toast.actionFailed', { action: t(labelKey), error: getErrorMessage(err) }));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <div className="row gap-8 wrap">
        {owner.status === 'pending' && (
          <Button size={size} icon={UserCheck} loading={busy} onClick={() => approve('common.approve')}>
            {t('common.approve')}
          </Button>
        )}
        {owner.status !== 'blocked' && (
          <Button size={size} variant="danger" icon={Ban} disabled={busy} onClick={() => setConfirmBlock(true)}>
            {t('common.block')}
          </Button>
        )}
        {owner.status === 'blocked' && (
          <Button size={size} variant="secondary" loading={busy} onClick={() => approve('common.unblock')}>
            {t('common.unblock')}
          </Button>
        )}
      </div>

      {confirmBlock && (
        <ConfirmModal
          title={t('admin.block.title', { name: owner.full_name })}
          message={t('admin.block.text', { name: owner.full_name })}
          confirmLabel={t('common.block')}
          danger
          onClose={() => setConfirmBlock(false)}
          onConfirm={async () => {
            await save('blocked');
            setConfirmBlock(false);
          }}
        />
      )}
    </>
  );
}

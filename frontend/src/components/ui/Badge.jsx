// Badge: tone = success | warning | danger | neutral | primary
// StatusBadge picks the tone and the (translated) label from a status, so they are the same everywhere.
import { useTranslation } from 'react-i18next';

const STATUS_TONES = {
  paid: 'success',
  active: 'success',
  approved: 'success',
  partial: 'warning',
  pending: 'danger',
  blocked: 'danger',
  left: 'neutral',
  'not-generated': 'neutral',
};

// Translation key for each status (payment, resident and account statuses)
const STATUS_KEYS = {
  paid: 'common.paymentStatus.paid',
  partial: 'common.paymentStatus.partial',
  pending: 'common.paymentStatus.pending',
  'not-generated': 'common.paymentStatus.notGenerated',
  active: 'common.residentStatus.active',
  left: 'common.residentStatus.left',
  approved: 'common.accountStatus.approved',
  blocked: 'common.accountStatus.blocked',
  waiting: 'common.accountStatus.pending',
};

export default function Badge({ tone = 'neutral', icon: Icon, children, className = '' }) {
  return (
    <span className={`badge badge-${tone} ${className}`}>
      {Icon && <Icon size={13} aria-hidden="true" />}
      {children}
    </span>
  );
}

// kind = 'account' shows "pending" as "Waiting for approval" (owners) instead of the payment wording
export function StatusBadge({ status, kind }) {
  const { t } = useTranslation();
  if (!status) return null;
  const key = kind === 'account' && status === 'pending' ? STATUS_KEYS.waiting : STATUS_KEYS[status];
  return <Badge tone={STATUS_TONES[status] || 'neutral'}>{key ? t(key) : status}</Badge>;
}

// Inline message box (form errors, page errors). type = error | success | warning | info
import { CircleAlert, CircleCheck, Info, TriangleAlert } from 'lucide-react';

const ICONS = { error: CircleAlert, success: CircleCheck, warning: TriangleAlert, info: Info };

export default function Alert({ type = 'error', children }) {
  if (!children) return null;
  const Icon = ICONS[type];
  return (
    <div className={`alert alert-${type}`} role={type === 'error' ? 'alert' : 'status'}>
      <Icon size={18} aria-hidden="true" />
      <div>{children}</div>
    </div>
  );
}

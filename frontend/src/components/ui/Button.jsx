// Button: variant = primary | secondary | danger | ghost; size = md | sm.
// Pass `to` to render a router Link styled as a button. `icon` is a lucide icon component.
import { Link } from 'react-router-dom';
import { LoaderCircle } from 'lucide-react';

export default function Button({
  variant = 'primary',
  size = 'md',
  icon: Icon,
  iconOnly = false,
  block = false,
  loading = false,
  to,
  className = '',
  children,
  type = 'button',
  disabled,
  ...props
}) {
  const classes = [
    'btn',
    `btn-${variant}`,
    size === 'sm' ? 'btn-sm' : '',
    iconOnly ? 'btn-icon' : '',
    block ? 'btn-block' : '',
    className,
  ]
    .filter(Boolean)
    .join(' ');

  const content = (
    <>
      {loading ? <LoaderCircle className="spin" size={18} /> : Icon && <Icon size={18} aria-hidden="true" />}
      {children && <span>{children}</span>}
    </>
  );

  if (to) {
    return (
      <Link to={to} className={classes} {...props}>
        {content}
      </Link>
    );
  }
  return (
    <button type={type} className={classes} disabled={disabled || loading} {...props}>
      {content}
    </button>
  );
}

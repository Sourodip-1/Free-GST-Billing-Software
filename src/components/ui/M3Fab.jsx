import { forwardRef } from 'react';

export const M3Fab = forwardRef(function M3Fab(
  {
    className = '',
    size = 'default',
    variant = 'primary',
    icon,
    label,
    lowered = false,
    children,
    ...props
  },
  ref
) {
  const showLabel = Boolean((label || children) && (size === 'extended' || variant === 'minimal'));

  return (
    <button
      ref={ref}
      type="button"
      className={`kilo-fab kilo-fab-${variant} kilo-fab-${size}${lowered ? ' is-lowered' : ''}${className ? ` ${className}` : ''}`}
      {...props}
    >
      {icon && <span className="kilo-fab-icon">{icon}</span>}
      {showLabel && <span className="kilo-fab-label">{label || children}</span>}
    </button>
  );
});

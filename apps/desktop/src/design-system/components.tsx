import React from 'react';

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'danger' | 'ghost';
  size?: 'sm' | 'md' | 'lg';
}

export const Button: React.FC<ButtonProps> = ({
  variant = 'primary',
  size = 'md',
  style,
  children,
  ...rest
}) => {
  const baseStyle: React.CSSProperties = {
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    fontWeight: 500,
    borderRadius: 'var(--lv-radius-sm)',
    border: '1px solid transparent',
    cursor: rest.disabled ? 'not-allowed' : 'pointer',
    opacity: rest.disabled ? 0.55 : 1,
    transition: 'background-color 120ms ease, border-color 120ms ease',
    fontFamily: 'inherit',
    padding:
      size === 'sm' ? '6px 10px' : size === 'lg' ? '10px 18px' : '8px 14px',
    fontSize: size === 'sm' ? 12 : size === 'lg' ? 14 : 13,
  };

  const variantStyles: Record<NonNullable<ButtonProps['variant']>, React.CSSProperties> = {
    primary: {
      background: 'var(--lv-accent)',
      color: 'var(--lv-accent-text)',
    },
    secondary: {
      background: 'var(--lv-bg-surface)',
      color: 'var(--lv-text-primary)',
      borderColor: 'var(--lv-border-strong)',
    },
    danger: {
      background: 'var(--lv-danger)',
      color: '#ffffff',
    },
    ghost: {
      background: 'transparent',
      color: 'var(--lv-text-secondary)',
    },
  };

  return (
    <button
      className="lv-btn"
      style={{ ...baseStyle, ...variantStyles[variant], ...style }}
      {...rest}
    >
      {children}
    </button>
  );
};

interface CardProps {
  title?: string;
  subtitle?: string;
  action?: React.ReactNode;
  children: React.ReactNode;
  style?: React.CSSProperties;
}

export const Card: React.FC<CardProps> = ({
  title,
  subtitle,
  action,
  children,
  style,
}) => (
  <section
    style={{
      background: 'var(--lv-bg-surface)',
      backdropFilter: 'var(--lv-glass-blur)',
      WebkitBackdropFilter: 'var(--lv-glass-blur)',
      border: '1px solid var(--lv-border)',
      borderRadius: 'var(--lv-radius-md)',
      boxShadow: 'var(--lv-shadow-sm), var(--lv-specular)',
      padding: 20,
      ...style,
    }}
  >
    {(title || action) && (
      <div
        style={{
          display: 'flex',
          alignItems: 'flex-start',
          justifyContent: 'space-between',
          gap: 12,
          marginBottom: 16,
        }}
      >
        <div>
          {title && (
            <h3 style={{ margin: 0, fontSize: 15, fontWeight: 600 }}>
              {title}
            </h3>
          )}
          {subtitle && (
            <p
              style={{
                margin: '4px 0 0',
                fontSize: 12,
                color: 'var(--lv-text-muted)',
              }}
            >
              {subtitle}
            </p>
          )}
        </div>
        {action}
      </div>
    )}
    {children}
  </section>
);

interface BadgeProps {
  tone?: 'neutral' | 'accent' | 'success' | 'warning' | 'danger';
  children: React.ReactNode;
}

export const Badge: React.FC<BadgeProps> = ({ tone = 'neutral', children }) => {
  const palette: Record<NonNullable<BadgeProps['tone']>, { bg: string; fg: string }> = {
    neutral: { bg: 'var(--lv-bg-subtle)', fg: 'var(--lv-text-secondary)' },
    accent: { bg: 'var(--lv-accent-soft)', fg: 'var(--lv-accent)' },
    success: { bg: 'var(--lv-success-soft)', fg: 'var(--lv-success)' },
    warning: { bg: 'var(--lv-warning-soft)', fg: 'var(--lv-warning)' },
    danger: { bg: 'var(--lv-danger-soft)', fg: 'var(--lv-danger)' },
  };

  return (
    <span
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 6,
        padding: '3px 9px',
        borderRadius: 999,
        fontSize: 11,
        fontWeight: 600,
        background: palette[tone].bg,
        color: palette[tone].fg,
      }}
    >
      {children}
    </span>
  );
};

export const StatusDot: React.FC<{
  status: 'online' | 'offline' | 'busy' | 'unknown' | 'warning';
}> = ({ status }) => {
  const color =
    status === 'online'
      ? 'var(--lv-success)'
      : status === 'busy' || status === 'warning'
        ? 'var(--lv-warning)'
        : status === 'offline'
          ? 'var(--lv-danger)'
          : 'var(--lv-text-muted)';

  return (
    <span
      style={{
        width: 8,
        height: 8,
        borderRadius: '50%',
        background: color,
        display: 'inline-block',
        flexShrink: 0,
      }}
    />
  );
};

export const Input: React.FC<React.InputHTMLAttributes<HTMLInputElement>> = ({
  style,
  ...rest
}) => (
  <input
    style={{
      width: '100%',
      padding: '8px 12px',
      fontSize: 13,
      borderRadius: 'var(--lv-radius-sm)',
      border: '1px solid var(--lv-border-strong)',
      background: 'var(--lv-bg-surface)',
      color: 'var(--lv-text-primary)',
      fontFamily: 'inherit',
      outline: 'none',
      ...style,
    }}
    {...rest}
  />
);

export const Select: React.FC<React.SelectHTMLAttributes<HTMLSelectElement>> = ({
  style,
  children,
  ...rest
}) => (
  <select
    style={{
      padding: '8px 10px',
      fontSize: 13,
      borderRadius: 'var(--lv-radius-sm)',
      border: '1px solid var(--lv-border-strong)',
      background: 'var(--lv-bg-surface)',
      color: 'var(--lv-text-primary)',
      fontFamily: 'inherit',
      outline: 'none',
      ...style,
    }}
    {...rest}
  >
    {children}
  </select>
);

export const Toggle: React.FC<{
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: string;
  description?: string;
}> = ({ checked, onChange, label, description }) => (
  <div
    onClick={() => onChange(!checked)}
    role="switch"
    aria-checked={checked}
    tabIndex={0}
    onKeyDown={(e) => {
      if (e.key === ' ' || e.key === 'Enter') {
        e.preventDefault();
        onChange(!checked);
      }
    }}
    style={{
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 16,
      padding: '10px 0',
      cursor: 'pointer',
      userSelect: 'none',
    }}
  >
    <div>
      <div style={{ fontSize: 13, fontWeight: 500 }}>{label}</div>
      {description && (
        <div style={{ fontSize: 12, color: 'var(--lv-text-muted)', marginTop: 2 }}>
          {description}
        </div>
      )}
    </div>
    <div
      style={{
        position: 'relative',
        width: 44,
        height: 24,
        borderRadius: 999,
        flexShrink: 0,
        background: checked ? 'var(--lv-accent)' : 'var(--lv-bg-hover)',
        border: '1px solid var(--lv-border-strong)',
        boxShadow: checked
          ? 'inset 0 1px 0 rgba(255,255,255,0.28), 0 2px 10px rgba(0,0,0,0.25)'
          : 'inset 0 1px 2px rgba(0,0,0,0.3)',
        transition: 'background-color 180ms ease',
      }}
    >
      <div
        style={{
          position: 'absolute',
          top: 2,
          left: 2,
          width: 18,
          height: 18,
          borderRadius: '50%',
          background: '#ffffff',
          boxShadow: '0 2px 6px rgba(0,0,0,0.35)',
          transform: checked ? 'translateX(20px)' : 'translateX(0px)',
          transition: 'transform 200ms cubic-bezier(0.22, 1, 0.36, 1)',
        }}
      />
    </div>
  </div>
);

export const EmptyState: React.FC<{
  icon: React.ReactNode;
  title: string;
  description: string;
  action?: React.ReactNode;
}> = ({ icon, title, description, action }) => (
  <div
    style={{
      textAlign: 'center',
      padding: '36px 20px',
      color: 'var(--lv-text-muted)',
      border: '1px dashed var(--lv-border-strong)',
      borderRadius: 'var(--lv-radius-md)',
    }}
  >
    <div style={{ marginBottom: 10, display: 'inline-flex', opacity: 0.7 }}>{icon}</div>
    <div style={{ fontSize: 14, fontWeight: 600, color: 'var(--lv-text-primary)' }}>
      {title}
    </div>
    <div style={{ fontSize: 12, marginTop: 4, maxWidth: 420, marginInline: 'auto' }}>
      {description}
    </div>
    {action && <div style={{ marginTop: 14 }}>{action}</div>}
  </div>
);

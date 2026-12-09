import type { ButtonHTMLAttributes, Ref } from 'react';
import '@/assets/css/Button.css';

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'secondary' | 'danger';
  pending?: boolean;
  pendingLabel?: string;
  ref?: Ref<HTMLButtonElement>;
};

export default function Button({
  variant = 'secondary',
  pending = false,
  pendingLabel,
  type = 'button',
  disabled,
  children,
  ...rest
}: ButtonProps) {
  return (
    <button
      {...rest}
      type={type}
      className={`button button--${variant}`}
      disabled={disabled || pending}
      aria-busy={pending || undefined}
    >
      <span className={pending && pendingLabel ? 'button__label button__label--hidden' : 'button__label'}>{children}</span>
      {pendingLabel && (
        <span className={pending ? 'button__label' : 'button__label button__label--hidden'} aria-hidden={!pending}>
          {pendingLabel}
        </span>
      )}
    </button>
  );
}

import type { ButtonHTMLAttributes, Ref } from 'react';
import type { IconName } from '@/lib/icons.ts';
import Icon from './Icon';
import '@/assets/css/Button.css';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'danger-solid';

interface ButtonStyle {
  variant?: ButtonVariant;
  iconOnly?: boolean;
  block?: boolean;
  large?: boolean;
}

export function buttonClasses({ variant = 'secondary', iconOnly = false, block = false, large = false }: ButtonStyle): string {
  return [
    'button',
    `button--${variant}`,
    iconOnly && 'button--icon-only',
    block && 'button--block',
    large && 'button--large',
  ]
    .filter(Boolean)
    .join(' ');
}

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> &
  ButtonStyle & {
    icon?: IconName;
    pending?: boolean;
    pendingLabel?: string;
    ref?: Ref<HTMLButtonElement>;
  };

export default function Button({
  variant = 'secondary',
  icon,
  iconOnly = false,
  block = false,
  large = false,
  pending = false,
  pendingLabel,
  type = 'button',
  disabled,
  onClick,
  children,
  ...rest
}: ButtonProps) {
  const hasPendingLabel = Boolean(pendingLabel);
  const leading = pending && !hasPendingLabel && icon ? <Icon name="LoaderCircle" spin /> : icon && <Icon name={icon} />;
  return (
    <button
      {...rest}
      type={type}
      className={buttonClasses({ variant, iconOnly, block, large })}
      disabled={disabled}
      aria-disabled={pending || undefined}
      aria-busy={pending || undefined}
      onClick={(event) => {
        if (pending) event.preventDefault();
        else onClick?.(event);
      }}
    >
      <span className={pending && hasPendingLabel ? 'button__label button__label--hidden' : 'button__label'}>
        {leading}
        {!iconOnly && children}
      </span>
      {hasPendingLabel && (
        <span className={pending ? 'button__label' : 'button__label button__label--hidden'} aria-hidden={!pending}>
          <Icon name="LoaderCircle" spin />
          {pendingLabel}
        </span>
      )}
    </button>
  );
}

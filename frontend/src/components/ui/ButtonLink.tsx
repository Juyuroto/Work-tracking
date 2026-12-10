import Link from 'next/link';
import type { ComponentProps } from 'react';
import type { IconName } from '@/lib/icons.ts';
import { buttonClasses } from './Button';
import type { ButtonVariant } from './Button';
import Icon from './Icon';
import '@/assets/css/Button.css';

type ButtonLinkProps = Omit<ComponentProps<typeof Link>, 'className'> & {
  variant?: ButtonVariant;
  icon?: IconName;
  iconOnly?: boolean;
  block?: boolean;
  large?: boolean;
};

export default function ButtonLink({ variant = 'secondary', icon, iconOnly = false, block = false, large = false, children, ...rest }: ButtonLinkProps) {
  return (
    <Link {...rest} className={buttonClasses({ variant, iconOnly, block, large })}>
      <span className="button__label">
        {icon && <Icon name={icon} />}
        {!iconOnly && children}
      </span>
    </Link>
  );
}

import type { ReactNode } from 'react';
import type { IconName } from '@/lib/icons.ts';
import type { Tone } from '@/lib/visual.ts';
import Icon from './Icon';
import '@/assets/css/Badge.css';

export type BadgeTone = Tone;

interface BadgeProps {
  tone: BadgeTone;
  icon?: IconName;
  compact?: boolean;
  label?: string;
  children?: ReactNode;
}

export default function Badge({ tone, icon, compact = false, label, children }: BadgeProps) {
  if (compact && icon) {
    return (
      <span className={`badge badge--compact tone-${tone}`} role="img" aria-label={label}>
        <Icon name={icon} size="sm" />
      </span>
    );
  }
  return (
    <span className={`badge tone-${tone}`}>
      {icon && <Icon name={icon} size="sm" />}
      {children}
    </span>
  );
}

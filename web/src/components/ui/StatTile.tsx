import Link from 'next/link';
import type { ReactNode } from 'react';
import type { IconName } from '@/lib/icons.ts';
import type { Tone } from '@/lib/visual.ts';
import Icon from './Icon';
import Skeleton from './Skeleton';
import '@/assets/css/StatTile.css';

interface StatTileProps {
  label: string;
  value?: number | string;
  icon: IconName;
  tone?: Tone;
  href?: string;
  size?: 'default' | 'hero' | 'compact';
  isLoading?: boolean;
  children?: ReactNode;
}

export default function StatTile({ label, value, icon, tone = 'accent', href, size = 'default', isLoading = false, children }: StatTileProps) {
  const classes = ['stat-tile', `stat-tile--${size}`, href && 'stat-tile--link', !isLoading && (value === 0 || value === '0') && 'stat-tile--zero']
    .filter(Boolean)
    .join(' ');
  const body = (
    <>
      <span className={`stat-tile__icon icon-pill tone-${tone}`}>
        <Icon name={icon} size={size === 'compact' ? 'sm' : 'md'} />
      </span>
      <span className="stat-tile__value">{isLoading ? <Skeleton shape="number" /> : (value ?? '—')}</span>
      <span className="stat-tile__label">{label}</span>
      {children && <span className="stat-tile__action">{children}</span>}
    </>
  );
  if (href) {
    return (
      <Link className={classes} href={href} aria-label={isLoading ? label : `${label} : ${value ?? 'indisponible'}`}>
        {body}
      </Link>
    );
  }
  return <div className={classes}>{body}</div>;
}

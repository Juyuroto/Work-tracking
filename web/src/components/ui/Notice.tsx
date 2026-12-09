import type { ReactNode } from 'react';
import type { IconName } from '@/lib/icons.ts';
import Icon from './Icon';
import '@/assets/css/Notice.css';

type NoticeTone = 'danger' | 'success' | 'info' | 'warning';

const ICONS: Record<NoticeTone, IconName> = {
  danger: 'CircleAlert',
  success: 'CircleCheck',
  info: 'Info',
  warning: 'TriangleAlert',
};

interface NoticeProps {
  tone: NoticeTone;
  children: ReactNode;
}

export default function Notice({ tone, children }: NoticeProps) {
  return (
    <div className={`notice tone-${tone}`} role={tone === 'danger' ? 'alert' : undefined}>
      <Icon name={ICONS[tone]} />
      <div className="notice__body">{children}</div>
    </div>
  );
}

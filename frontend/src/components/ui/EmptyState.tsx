import type { ReactNode } from 'react';
import type { IconName } from '@/lib/icons.ts';
import Icon from './Icon';
import '@/assets/css/EmptyState.css';

interface EmptyStateProps {
  icon: IconName;
  title: string;
  description?: string;
  headingLevel?: 1 | 2 | 3;
  children?: ReactNode;
}

const HEADINGS = { 1: 'h1', 2: 'h2', 3: 'h3' } as const;

export default function EmptyState({ icon, title, description, headingLevel = 2, children }: EmptyStateProps) {
  const Heading = HEADINGS[headingLevel];
  return (
    <div className="empty-state">
      <span className="empty-state__art" aria-hidden="true">
        <span className="empty-state__dot empty-state__dot--lg" />
        <span className="empty-state__dot empty-state__dot--sm" />
        <span className="empty-state__pill">
          <Icon name={icon} size="xl" />
        </span>
      </span>
      <Heading className="empty-state__title">{title}</Heading>
      {description && <p className="empty-state__description">{description}</p>}
      {children && <div className="empty-state__action">{children}</div>}
    </div>
  );
}

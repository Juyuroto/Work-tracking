import type { ReactNode } from 'react';
import type { IconName } from '@/lib/icons.ts';
import Icon from './Icon';
import '@/assets/css/Section.css';

interface SectionProps {
  title: string;
  action?: ReactNode;
  icon?: IconName;
  children: ReactNode;
}

export default function Section({ title, action, icon, children }: SectionProps) {
  return (
    <section className="section">
      <div className="section__head">
        <h2 className="section__title">
          {icon && <Icon name={icon} className="section__icon" />}
          {title}
        </h2>
        {action}
      </div>
      {children}
    </section>
  );
}

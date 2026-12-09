import type { ReactNode } from 'react';
import '@/assets/css/Section.css';

interface SectionProps {
  title: string;
  action?: ReactNode;
  children: ReactNode;
}

export default function Section({ title, action, children }: SectionProps) {
  return (
    <section className="section">
      <div className="section__head">
        <h2 className="section__title">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

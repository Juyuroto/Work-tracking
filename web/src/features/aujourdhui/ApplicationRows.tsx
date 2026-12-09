import Link from 'next/link';
import type { ReactNode } from 'react';
import CompanyAvatar from '@/components/ui/CompanyAvatar';
import Icon from '@/components/ui/Icon';
import type { IconName } from '@/lib/icons';
import '@/assets/css/ApplicationRows.css';

export interface ApplicationRow {
  id: number;
  title: string;
  company?: string;
  icon: IconName;
  detail: string;
  tone: 'neutral' | 'warning' | 'danger';
  badge?: ReactNode;
}

export default function ApplicationRows({ rows }: { rows: ApplicationRow[] }) {
  return (
    <ul className="application-rows">
      {rows.map((row) => (
        <li key={row.id}>
          <Link className="application-rows__link" href={`/candidatures/${row.id}`}>
            <CompanyAvatar name={row.company ?? row.title} />
            <span className="application-rows__main">
              <span className="application-rows__title">{row.title}</span>
              {row.company && <span className="application-rows__company">{row.company}</span>}
              <span className={`application-rows__detail tone-${row.tone}`}>
                <Icon name={row.icon} size="sm" />
                {row.detail}
              </span>
            </span>
            {row.badge}
          </Link>
        </li>
      ))}
    </ul>
  );
}

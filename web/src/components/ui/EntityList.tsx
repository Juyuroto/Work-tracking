import Link from 'next/link';
import type { ReactNode } from 'react';
import type { IconName } from '@/lib/icons.ts';
import CompanyAvatar from './CompanyAvatar';
import Icon from './Icon';
import '@/assets/css/EntityList.css';

export interface EntityDetail {
  icon: IconName;
  text: string;
}

export interface EntityItem {
  key: number;
  href: string;
  title: string;
  meta: string;
  badge?: ReactNode;
  avatar?: string;
  icon?: IconName;
  details?: EntityDetail[];
}

export default function EntityList({ items }: { items: EntityItem[] }) {
  return (
    <ul className="entity-list grid-cards">
      {items.map((item) => (
        <li className="entity-list__item card card--interactive" key={item.key}>
          {item.avatar !== undefined && <CompanyAvatar name={item.avatar} />}
          {item.avatar === undefined && item.icon && (
            <span className="icon-pill">
              <Icon name={item.icon} />
            </span>
          )}
          <div className="entity-list__main">
            <Link className="entity-list__title card__link" href={item.href}>
              {item.title}
            </Link>
            {item.meta && <p className="entity-list__meta">{item.meta}</p>}
            {item.details && item.details.length > 0 && (
              <ul className="meta-list">
                {item.details.map((detail) => (
                  <li className="meta" key={`${detail.icon}-${detail.text}`}>
                    <Icon name={detail.icon} size="sm" />
                    <span>{detail.text}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
          {item.badge && <div className="entity-list__aside card__action">{item.badge}</div>}
          <Icon name="ChevronRight" className="entity-list__chevron" />
        </li>
      ))}
    </ul>
  );
}

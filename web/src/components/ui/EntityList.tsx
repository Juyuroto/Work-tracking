import Link from 'next/link';
import type { ReactNode } from 'react';
import '@/assets/css/EntityList.css';

export interface EntityItem {
  key: number;
  href: string;
  title: string;
  meta: string;
  badge?: ReactNode;
}

export default function EntityList({ items }: { items: EntityItem[] }) {
  return (
    <ul className="entity-list">
      {items.map((item) => (
        <li className="entity-list__item" key={item.key}>
          <div className="entity-list__main">
            <Link className="entity-list__title" href={item.href}>
              {item.title}
            </Link>
            {item.meta && <p className="entity-list__meta">{item.meta}</p>}
          </div>
          {item.badge}
        </li>
      ))}
    </ul>
  );
}

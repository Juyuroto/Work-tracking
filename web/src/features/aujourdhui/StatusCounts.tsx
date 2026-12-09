import Link from 'next/link';
import { APPLICATION_STATUS_LABELS } from '@/lib/labels';
import type { StatusCount } from './summary';
import '@/assets/css/StatusCounts.css';

export default function StatusCounts({ counts }: { counts: StatusCount[] }) {
  return (
    <ul className="status-counts">
      {counts.map(({ status, count }) => (
        <li className="status-counts__item" key={status}>
          <Link className="status-counts__link" href="/candidatures">
            <span className="status-counts__count">{count}</span>
            <span>{APPLICATION_STATUS_LABELS[status]}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

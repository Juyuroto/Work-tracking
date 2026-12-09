import StatTile from '@/components/ui/StatTile';
import { APPLICATION_STATUS_LABELS } from '@/lib/labels';
import { APPLICATION_STATUS_ICONS } from '@/lib/visual';
import type { StatusCount } from './summary';
import { totalCount } from './summary';
import '@/assets/css/StatusCounts.css';

const BAR_WIDTH = 100;
const BAR_HEIGHT = 8;

export default function StatusCounts({ counts }: { counts: StatusCount[] }) {
  const total = totalCount(counts);
  const segments = counts
    .filter((item) => item.count > 0)
    .map((item, index, shown) => {
      const before = shown.slice(0, index).reduce((sum, previous) => sum + previous.count, 0);
      return { ...item, x: (before / total) * BAR_WIDTH, width: (item.count / total) * BAR_WIDTH };
    });
  return (
    <div className="status-counts">
      {total > 0 && (
        <svg className="status-counts__bar" viewBox={`0 0 ${BAR_WIDTH} ${BAR_HEIGHT}`} preserveAspectRatio="none" aria-hidden="true" focusable="false">
          {segments.map((segment) => (
            <rect
              className={`status-counts__segment tone-${segment.status}`}
              key={segment.status}
              x={segment.x}
              width={segment.width}
              height={BAR_HEIGHT}
            />
          ))}
        </svg>
      )}
      <ul className="grid-tiles">
        {counts.map(({ status, count }) => (
          <li key={status}>
            <StatTile
              size="compact"
              label={APPLICATION_STATUS_LABELS[status]}
              value={count}
              icon={APPLICATION_STATUS_ICONS[status]}
              tone={status}
              href="/candidatures"
            />
          </li>
        ))}
      </ul>
    </div>
  );
}

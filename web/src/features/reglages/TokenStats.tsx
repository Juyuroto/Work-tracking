import Icon from '@/components/ui/Icon';
import StatTile from '@/components/ui/StatTile';
import type { Token } from '@/lib/api/types';
import { formatDateTime } from '@/lib/format';
import { relativeTime } from './relative';
import '@/assets/css/TokenStats.css';

export default function TokenStats({ tokens }: { tokens: Token[] }) {
  const active = tokens.filter((token) => !token.revoked_at);
  const lastUsed = tokens
    .map((token) => token.last_used_at)
    .filter((value): value is string => Boolean(value))
    .sort()
    .at(-1);
  return (
    <div className="grid-tiles">
      <StatTile label={active.length > 1 ? 'Jetons actifs' : 'Jeton actif'} value={active.length} icon="KeyRound" tone="success" />
      <div className="token-stats__tile">
        <span className="icon-pill tone-info">
          <Icon name="Clock" />
        </span>
        <span className="token-stats__value">
          {lastUsed ? <time dateTime={lastUsed} title={formatDateTime(lastUsed)}>{relativeTime(lastUsed)}</time> : 'Jamais'}
        </span>
        <span className="token-stats__label">Dernière utilisation</span>
      </div>
    </div>
  );
}

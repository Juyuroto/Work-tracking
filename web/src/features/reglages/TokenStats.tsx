import StatTile from '@/components/ui/StatTile';
import type { Token } from '@/lib/api/types';
import { formatRelative } from '@/lib/format';
import '@/assets/css/TokenStats.css';

export default function TokenStats({ tokens }: { tokens: Token[] }) {
  const active = tokens.filter((token) => !token.revoked_at);
  const lastUsed = tokens
    .map((token) => token.last_used_at)
    .filter((value): value is string => Boolean(value))
    .sort()
    .at(-1);
  return (
    <div className="token-stats">
      <StatTile label={active.length > 1 ? 'Jetons actifs' : 'Jeton actif'} value={active.length} icon="KeyRound" tone="success" size="compact" />
      <StatTile label="Dernière utilisation" value={lastUsed ? formatRelative(lastUsed) : 'Jamais'} icon="Clock" tone="info" size="compact" />
    </div>
  );
}

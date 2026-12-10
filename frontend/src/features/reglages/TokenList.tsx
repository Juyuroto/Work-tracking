'use client';

import Badge from '@/components/ui/Badge';
import ConfirmDelete from '@/components/ui/ConfirmDelete';
import Icon from '@/components/ui/Icon';
import type { Token } from '@/lib/api/types';
import { formatDateTime, formatRelative } from '@/lib/format';
import { useRevokeToken } from './hooks';
import { SCOPE_ICONS } from './scopes';
import '@/assets/css/TokenList.css';

interface TokenListProps {
  tokens: Token[];
  onRevoked: (name: string) => void;
  onRevokeDone: (id: number) => void;
}

const AGENT_TOKEN_NAME = 'agent';
const AGENT_REVOKE_WARNING =
  'Ce jeton est celui de l’agent de veille (WT_TOKEN du .env). Après révocation, l’agent s’arrête et le jeton reste révoqué même après un redémarrage. Pour le réactiver : nouveau WT_TOKEN dans le .env, puis make up.';

function Moment({ iso, prefix }: { iso: string; prefix: string }) {
  return (
    <>
      {prefix} <time dateTime={iso} title={formatDateTime(iso)}>{formatRelative(iso)}</time>
    </>
  );
}

export default function TokenList({ tokens, onRevoked, onRevokeDone }: TokenListProps) {
  const revoke = useRevokeToken();
  return (
    <ul className="token-list grid-cards">
      {tokens.map((token) => (
        <li className={token.revoked_at ? 'token-card card card--muted token-card--revoked' : 'token-card card'} key={token.id} id={`token-${token.id}`} tabIndex={-1}>
          <div className="token-card__head">
            <span className={`icon-pill ${token.revoked_at ? 'tone-neutral' : 'tone-success'}`}>
              <Icon name="KeyRound" />
            </span>
            <p className="token-card__name">{token.name}</p>
            {token.revoked_at ? (
              <Badge tone="neutral" icon="Lock">Révoqué</Badge>
            ) : (
              <Badge tone="success" icon="CircleCheck">Actif</Badge>
            )}
          </div>
          {token.name === AGENT_TOKEN_NAME && (
            <Badge tone="info" icon="Bot">Fourni par le .env</Badge>
          )}
          <ul className="chip-list" aria-label={`Droits du jeton ${token.name}`}>
            {token.scopes.map((scope) => (
              <li key={scope}>
                <span className="chip">
                  <Icon name={SCOPE_ICONS[scope]} size="sm" />
                  {scope}
                </span>
              </li>
            ))}
          </ul>
          <ul className="token-card__meta meta-list">
            <li className="meta">
              <Icon name="Calendar" size="sm" />
              <span><Moment iso={token.created_at} prefix="Créé" /></span>
            </li>
            <li className="meta">
              <Icon name="Clock" size="sm" />
              <span>{token.last_used_at ? <Moment iso={token.last_used_at} prefix="Utilisé" /> : 'Jamais utilisé'}</span>
            </li>
            {token.revoked_at && (
              <li className="meta">
                <Icon name="Lock" size="sm" />
                <span><Moment iso={token.revoked_at} prefix="Révoqué" /></span>
              </li>
            )}
          </ul>
          {!token.revoked_at && (
            <ConfirmDelete
              label="Révoquer"
              ariaLabel={`Révoquer le jeton ${token.name}`}
              confirmLabel="Confirmer la révocation"
              pendingLabel="Révocation…"
              warning={token.name === AGENT_TOKEN_NAME ? AGENT_REVOKE_WARNING : `Révoquer « ${token.name} » : l’agent ou l’outil qui l’utilise ne pourra plus se connecter. Action irréversible.`}
              isPending={revoke.isPending && revoke.variables === token.id}
              error={revoke.isError && revoke.variables === token.id ? revoke.error : null}
              onConfirm={() => revoke.mutate(token.id, {
                  onSuccess: () => {
                    onRevokeDone(token.id);
                    onRevoked(token.name);
                  },
                })}
            />
          )}
        </li>
      ))}
    </ul>
  );
}

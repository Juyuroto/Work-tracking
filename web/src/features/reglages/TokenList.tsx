'use client';

import Badge from '@/components/ui/Badge';
import ConfirmDelete from '@/components/ui/ConfirmDelete';
import type { Token } from '@/lib/api/types';
import { formatDateTime } from '@/lib/format';
import { useRevokeToken } from './hooks';
import '@/assets/css/TokenList.css';

interface TokenListProps {
  tokens: Token[];
  onRevoked: (name: string) => void;
  onRevokeStart: (id: number) => void;
}

export default function TokenList({ tokens, onRevoked, onRevokeStart }: TokenListProps) {
  const revoke = useRevokeToken();
  return (
    <ul className="token-list">
      {tokens.map((token) => (
        <li className="token-list__item" key={token.id} id={`token-${token.id}`} tabIndex={-1}>
          <div className="token-list__main">
            <p className="token-list__name">
              {token.name} {token.revoked_at && <Badge tone="danger">Révoqué</Badge>}
            </p>
            <ul className="token-list__scopes" aria-label={`Droits du jeton ${token.name}`}>
              {token.scopes.map((scope) => (
                <li key={scope}>
                  <Badge tone="neutral">{scope}</Badge>
                </li>
              ))}
            </ul>
            <p className="token-list__meta">
              Créé le <time dateTime={token.created_at}>{formatDateTime(token.created_at)}</time> ·{' '}
              {token.last_used_at ? (
                <>
                  Dernière utilisation le <time dateTime={token.last_used_at}>{formatDateTime(token.last_used_at)}</time>
                </>
              ) : (
                'Jamais utilisé'
              )}
              {token.revoked_at && (
                <>
                  {' · Révoqué le '}
                  <time dateTime={token.revoked_at}>{formatDateTime(token.revoked_at)}</time>
                </>
              )}
            </p>
          </div>
          {!token.revoked_at && (
            <ConfirmDelete
              label="Révoquer"
              ariaLabel={`Révoquer le jeton ${token.name}`}
              confirmLabel="Confirmer la révocation"
              pendingLabel="Révocation…"
              warning={`Révoquer « ${token.name} » : l’agent ou l’outil qui l’utilise ne pourra plus se connecter. Action irréversible.`}
              isPending={revoke.isPending && revoke.variables === token.id}
              error={revoke.isError && revoke.variables === token.id ? revoke.error : null}
              onConfirm={() => revoke.mutate(token.id, {
                  onSuccess: () => {
                    onRevokeStart(token.id);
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

'use client';

import { useRef, useState } from 'react';
import PageHeader from '@/components/layout/PageHeader';
import ButtonLink from '@/components/ui/ButtonLink';
import LiveRegion from '@/components/ui/LiveRegion';
import EmptyState from '@/components/ui/EmptyState';
import QueryState from '@/components/ui/QueryState';
import Section from '@/components/ui/Section';
import { useTokens } from './hooks';
import TokenForm from './TokenForm';
import TokenList from './TokenList';
import TokenSecret from './TokenSecret';
import TokenStats from './TokenStats';
import '@/assets/css/SettingsView.css';

interface Created {
  name: string;
  secret: string;
}

export default function SettingsView() {
  const tokens = useTokens();
  const [created, setCreated] = useState<Created | null>(null);
  const [announcement, setAnnouncement] = useState({ message: '', count: 0 });
  const listRef = useRef<HTMLDivElement>(null);

  function announce(message: string) {
    setAnnouncement((previous) => ({ message, count: previous.count + 1 }));
  }

  function dismiss() {
    setCreated(null);
    announce('Jeton masqué.');
    listRef.current?.focus();
  }

  return (
    <>
      <PageHeader title="Réglages" description="Jetons d’accès à l’API, par exemple pour l’agent de veille." icon="Settings">
        <ButtonLink variant="primary" icon="Plus" href="#creer-jeton">
          Créer un jeton
        </ButtonLink>
      </PageHeader>
      <LiveRegion className="settings-view__announcement">
        <span key={announcement.count}>{announcement.message}</span>
      </LiveRegion>
      {created && <TokenSecret key={created.secret} name={created.name} secret={created.secret} onDismiss={dismiss} />}
      <div ref={listRef} tabIndex={-1} className="settings-view__stack">
        {!tokens.isPending && !tokens.error && <TokenStats tokens={tokens.data ?? []} />}
        <Section title="Jetons API" icon="KeyRound">
          <QueryState isPending={tokens.isPending} error={tokens.error} onRetry={() => void tokens.refetch()}>
            {(tokens.data ?? []).length === 0 ? (
              <EmptyState icon="KeyRound" title="Aucun jeton" description="Créez un jeton pour connecter l’agent de veille." />
            ) : (
              <TokenList
                tokens={tokens.data ?? []}
                onRevokeDone={(id) => document.getElementById(`token-${id}`)?.focus()}
                onRevoked={(name) => announce(`Jeton « ${name} » révoqué.`)}
              />
            )}
          </QueryState>
        </Section>
      </div>
      <div id="creer-jeton" className="settings-view__stack">
        <Section title="Créer un jeton" icon="Plus">
          <TokenForm
            onCreated={(result) => {
              setCreated({ name: result.token.name, secret: result.secret });
              announce(`Jeton « ${result.token.name} » créé. Copiez-le maintenant : il s’affiche une seule fois.`);
            }}
          />
        </Section>
      </div>
    </>
  );
}

'use client';

import { useEffect, useRef, useState } from 'react';
import PageHeader from '@/components/layout/PageHeader';
import Button from '@/components/ui/Button';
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
  const [formOpen, setFormOpen] = useState<boolean | null>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const formRef = useRef<HTMLDivElement>(null);
  const isEmpty = !tokens.isPending && !tokens.error && (tokens.data ?? []).length === 0;
  const showForm = formOpen ?? isEmpty;

  useEffect(() => {
    if (formOpen) formRef.current?.querySelector('input')?.focus();
  }, [formOpen]);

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
        {!(isEmpty && showForm) && (
          <Button variant="primary" icon={showForm ? 'X' : 'Plus'} aria-expanded={showForm} aria-controls="creer-jeton" onClick={() => setFormOpen(!showForm)}>
            {showForm ? 'Fermer le formulaire' : 'Créer un jeton'}
          </Button>
        )}
      </PageHeader>
      <LiveRegion className="settings-view__announcement">
        <span key={announcement.count}>{announcement.message}</span>
      </LiveRegion>
      {created && <TokenSecret key={created.secret} name={created.name} secret={created.secret} onDismiss={dismiss} />}
      <div ref={listRef} tabIndex={-1} className="settings-view__stack">
        {(tokens.data ?? []).length > 0 && <TokenStats tokens={tokens.data ?? []} />}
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
      <div id="creer-jeton" ref={formRef} hidden={!showForm}>
        {showForm && (
          <TokenForm
            onCreated={(result) => {
              setCreated({ name: result.token.name, secret: result.secret });
              setFormOpen(false);
              announce(`Jeton « ${result.token.name} » créé. Copiez-le maintenant : il s’affiche une seule fois.`);
            }}
          />
        )}
      </div>
    </>
  );
}

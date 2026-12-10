'use client';

import { useEffect, useRef, useState } from 'react';
import PageHeader from '@/components/layout/PageHeader';
import Button from '@/components/ui/Button';
import EmptyState from '@/components/ui/EmptyState';
import LiveRegion from '@/components/ui/LiveRegion';
import QueryState from '@/components/ui/QueryState';
import Section from '@/components/ui/Section';
import { useSources } from './hooks';
import PlatformForm from './PlatformForm';
import PlatformList from './PlatformList';
import '@/assets/css/PlatformsView.css';

export default function PlatformsView() {
  const sources = useSources();
  const [announcement, setAnnouncement] = useState({ message: '', count: 0 });
  const [formOpen, setFormOpen] = useState(false);
  const formRef = useRef<HTMLDivElement>(null);
  const addButton = useRef<HTMLButtonElement>(null);
  const items = sources.data ?? [];

  useEffect(() => {
    if (formOpen) formRef.current?.querySelector('input')?.focus();
  }, [formOpen]);

  function closeForm() {
    setFormOpen(false);
    addButton.current?.focus();
  }

  function announce(message: string) {
    setAnnouncement((previous) => ({ message, count: previous.count + 1 }));
  }

  return (
    <>
      <PageHeader
        title="Plateformes"
        description="L’agent consulte les plateformes activées, dans cet ordre, à chaque passe. LinkedIn et Indeed sont toujours ignorés."
        icon="Globe"
      >
        <Button ref={addButton} variant="primary" icon={formOpen ? 'X' : 'Plus'} aria-expanded={formOpen} aria-controls="ajouter-plateforme" onClick={() => (formOpen ? closeForm() : setFormOpen(true))}>
          {formOpen ? 'Fermer le formulaire' : 'Ajouter une plateforme'}
        </Button>
      </PageHeader>
      <LiveRegion className="platforms-view__announcement">
        <span key={announcement.count}>{announcement.message}</span>
      </LiveRegion>
      <div id="ajouter-plateforme" ref={formRef} hidden={!formOpen}>
        {formOpen && (
          <PlatformForm
            onCancel={closeForm}
            onSaved={(saved) => {
              closeForm();
              announce(`Plateforme « ${saved.name} » ajoutée.`);
            }}
          />
        )}
      </div>
      <Section title="Par ordre de priorité" icon="Globe">
        <QueryState isPending={sources.isPending} error={sources.error} onRetry={() => void sources.refetch()}>
          {items.length === 0 ? (
            <EmptyState icon="Globe" title="Aucune plateforme" description="Ajoutez un site où l’agent doit chercher des offres." />
          ) : (
            <PlatformList sources={items} onAnnounce={announce} />
          )}
        </QueryState>
      </Section>
    </>
  );
}

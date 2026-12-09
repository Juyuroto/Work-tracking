'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import ConfirmDelete from '@/components/ui/ConfirmDelete';
import LiveRegion from '@/components/ui/LiveRegion';
import QueryState from '@/components/ui/QueryState';
import Section from '@/components/ui/Section';
import Button from '@/components/ui/Button';
import { useAllApplications } from '@/features/candidatures/hooks';
import { useAllCompanies } from '@/features/entreprises/hooks';
import { useAllContacts } from '@/features/contacts/hooks';
import type { Interaction } from '@/lib/api/types';
import { formatDay } from '@/lib/format';
import { INTERACTION_KIND_LABELS } from '@/lib/labels';
import InteractionForm from './InteractionForm';
import { useDeleteInteraction, useInteractions } from './hooks';
import type { InteractionScope } from './hooks';
import '@/assets/css/InteractionsSection.css';

export default function InteractionsSection({ scope }: { scope: InteractionScope }) {
  const interactions = useInteractions(scope);
  const applications = useAllApplications();
  const contacts = useAllContacts();
  const companies = useAllCompanies();
  const remove = useDeleteInteraction();
  const [editingId, setEditingId] = useState<number>();
  const [formKey, setFormKey] = useState(0);
  const [announcement, setAnnouncement] = useState({ message: '', count: 0 });
  const pendingFocus = useRef<string | null>(null);
  const announcementRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (announcement.message) announcementRef.current?.focus();
  }, [announcement]);

  useEffect(() => {
    const target = pendingFocus.current;
    if (!target) return;
    pendingFocus.current = null;
    const element = document.getElementById(target);
    if (element instanceof HTMLButtonElement) element.focus();
    else element?.querySelector<HTMLElement>('input, select, textarea')?.focus();
  });

  function announce(message: string) {
    setAnnouncement((previous) => ({ message, count: previous.count + 1 }));
  }

  const applicationList = applications.data ?? [];
  const contactList = contacts.data ?? [];
  const companyNames = new Map((companies.data ?? []).map((item) => [item.id, item.name]));
  const applicationTitles = new Map(applicationList.map((item) => [item.id, item.title]));
  const contactNames = new Map(contactList.map((item) => [item.id, item.name]));
  const sorted = [...(interactions.data ?? [])].sort((a, b) => b.happened_on.localeCompare(a.happened_on) || b.id - a.id);

  function relatedLink(item: Interaction) {
    if (scope.applicationId !== undefined) {
      const name = item.contact_id === undefined ? undefined : contactNames.get(item.contact_id);
      return name && item.contact_id !== undefined ? <Link href={`/contacts/${item.contact_id}`}>{name}</Link> : null;
    }
    const title = applicationTitles.get(item.application_id);
    return title ? <Link href={`/candidatures/${item.application_id}`}>{title}</Link> : null;
  }

  function handleDelete(id: number) {
    remove.mutate(id, { onSuccess: () => announce('Échange supprimé.') });
  }

  return (
    <>
      <Section title="Échanges">
        <LiveRegion ref={announcementRef} focusable className="interactions-section__announcement">
          <span key={announcement.count}>{announcement.message}</span>
        </LiveRegion>
        <QueryState isPending={interactions.isPending} error={interactions.error} onRetry={() => void interactions.refetch()}>
          {sorted.length === 0 ? (
            <p>Aucun échange enregistré.</p>
          ) : (
            <ol className="interactions-section__list">
              {sorted.map((item) => (
                <li className="interactions-section__item" key={item.id} id={`interaction-${item.id}`}>
                  {editingId === item.id ? (
                    <InteractionForm
                      scope={scope}
                      interaction={item}
                      applications={applicationList}
                      contacts={contactList}
                      companyNames={companyNames}
                      onSaved={() => {
                        setEditingId(undefined);
                        announce('Échange modifié.');
                      }}
                      onCancel={() => {
                        pendingFocus.current = `interaction-edit-${item.id}`;
                        setEditingId(undefined);
                      }}
                    />
                  ) : (
                    <>
                      <div className="interactions-section__main">
                        <p className="interactions-section__head">
                          <time dateTime={item.happened_on}>{formatDay(item.happened_on)}</time>
                          <span>{INTERACTION_KIND_LABELS[item.kind]}</span>
                          {relatedLink(item)}
                        </p>
                        {item.summary && <p className="interactions-section__summary">{item.summary}</p>}
                      </div>
                      <div className="interactions-section__actions">
                        <Button
                          id={`interaction-edit-${item.id}`}
                          aria-label={`Modifier l’échange ${INTERACTION_KIND_LABELS[item.kind].toLowerCase()} du ${formatDay(item.happened_on)}`}
                          onClick={() => {
                            pendingFocus.current = `interaction-${item.id}`;
                            setEditingId(item.id);
                          }}
                        >
                          Modifier
                        </Button>
                        <ConfirmDelete
                          label="Supprimer"
                          ariaLabel={`Supprimer l’échange du ${formatDay(item.happened_on)}`}
                          warning="Supprimer cet échange ?"
                          isPending={remove.isPending && remove.variables === item.id}
                          error={remove.isError && remove.variables === item.id ? remove.error : null}
                          onConfirm={() => handleDelete(item.id)}
                        />
                      </div>
                    </>
                  )}
                </li>
              ))}
            </ol>
          )}
        </QueryState>
      </Section>
      <Section title="Ajouter un échange">
        <InteractionForm
          key={formKey}
          scope={scope}
          applications={applicationList}
          contacts={contactList}
          companyNames={companyNames}
          onSaved={() => {
            setFormKey((value) => value + 1);
            announce('Échange ajouté.');
          }}
        />
      </Section>
    </>
  );
}

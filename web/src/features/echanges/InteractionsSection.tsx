'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import ConfirmDelete from '@/components/ui/ConfirmDelete';
import LiveRegion from '@/components/ui/LiveRegion';
import QueryState from '@/components/ui/QueryState';
import Section from '@/components/ui/Section';
import Button from '@/components/ui/Button';
import EmptyState from '@/components/ui/EmptyState';
import Badge from '@/components/ui/Badge';
import Icon from '@/components/ui/Icon';
import { useAllApplications } from '@/features/candidatures/hooks';
import { useAllCompanies } from '@/features/entreprises/hooks';
import { useAllContacts } from '@/features/contacts/hooks';
import type { Interaction } from '@/lib/api/types';
import { formatDay, todayInParis } from '@/lib/format';
import { INTERACTION_KIND_LABELS } from '@/lib/labels';
import { INTERACTION_ICONS } from '@/lib/visual';
import InteractionForm from './InteractionForm';
import { KIND_TONES } from './kinds';
import { relativeDay } from './relative';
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

  const today = todayInParis();

  function relatedLink(item: Interaction) {
    if (scope.applicationId !== undefined) {
      const name = item.contact_id === undefined ? undefined : contactNames.get(item.contact_id);
      return name && item.contact_id !== undefined ? (
        <Link className="interactions-section__related" href={`/contacts/${item.contact_id}`}>
          <Icon name="UserRound" size="sm" />
          {name}
        </Link>
      ) : null;
    }
    const title = applicationTitles.get(item.application_id);
    return title ? (
      <Link className="interactions-section__related" href={`/candidatures/${item.application_id}`}>
        <Icon name="Briefcase" size="sm" />
        {title}
      </Link>
    ) : null;
  }

  function describe(item: Interaction, index: number) {
    return `${INTERACTION_KIND_LABELS[item.kind].toLowerCase()} du ${formatDay(item.happened_on)}, ${index + 1} sur ${sorted.length}`;
  }

  function handleDelete(id: number) {
    remove.mutate(id, { onSuccess: () => announce('Échange supprimé.') });
  }

  return (
    <>
      <Section title="Échanges" icon="MessagesSquare" action={sorted.length > 0 ? <span className="interactions-section__count">{sorted.length}</span> : undefined}>
        <LiveRegion ref={announcementRef} focusable className="interactions-section__announcement">
          <span key={announcement.count}>{announcement.message}</span>
        </LiveRegion>
        <QueryState isPending={interactions.isPending} error={interactions.error} onRetry={() => void interactions.refetch()}>
          {sorted.length === 0 ? (
            <EmptyState icon="MessagesSquare" headingLevel={3} title="Aucun échange enregistré" description="Mails, appels, entretiens : ajoutez le premier échange ci-dessous." />
          ) : (
            <ol className="interactions-section__list">
              {sorted.map((item, index) => (
                <li className={`interactions-section__item tone-${KIND_TONES[item.kind]}`} key={item.id} id={`interaction-${item.id}`}>
                  <span className="icon-pill interactions-section__pin" aria-hidden="true">
                    <Icon name={INTERACTION_ICONS[item.kind]} />
                  </span>
                  {editingId === item.id ? (
                    <InteractionForm
                      ariaLabel={`Modifier l’échange ${describe(item, index)}`}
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
                    <div className="interactions-section__card">
                      <div className="interactions-section__head">
                        <Badge tone={KIND_TONES[item.kind]} icon={INTERACTION_ICONS[item.kind]}>
                          {INTERACTION_KIND_LABELS[item.kind]}
                        </Badge>
                        <time className="interactions-section__date" dateTime={item.happened_on}>
                          <span className="interactions-section__relative">{relativeDay(item.happened_on, today)}</span>
                          <span className="interactions-section__absolute">{formatDay(item.happened_on)}</span>
                        </time>
                        {relatedLink(item)}
                        <div className="interactions-section__actions">
                          <Button
                            id={`interaction-edit-${item.id}`}
                            variant="ghost"
                            icon="Pencil"
                            iconOnly
                            aria-label={`Modifier l’échange ${describe(item, index)}`}
                            onClick={() => {
                              pendingFocus.current = `interaction-${item.id}`;
                              setEditingId(item.id);
                            }}
                          >
                            Modifier
                          </Button>
                          <ConfirmDelete
                            label="Supprimer"
                            ariaLabel={`Supprimer l’échange ${describe(item, index)}`}
                            warning="Supprimer cet échange ?"
                            isPending={remove.isPending && remove.variables === item.id}
                            error={remove.isError && remove.variables === item.id ? remove.error : null}
                            onConfirm={() => handleDelete(item.id)}
                          />
                        </div>
                      </div>
                      {item.summary && <p className="interactions-section__summary">{item.summary}</p>}
                    </div>
                  )}
                </li>
              ))}
            </ol>
          )}
        </QueryState>
      </Section>
      <Section title="Ajouter un échange" icon="Plus">
        <InteractionForm
          ariaLabel="Ajouter un échange"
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

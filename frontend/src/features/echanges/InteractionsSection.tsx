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
import { formatDay, formatRelative, todayInParis } from '@/lib/format';
import { INTERACTION_KIND_LABELS } from '@/lib/labels';
import { INTERACTION_ICONS } from '@/lib/visual';
import InteractionForm from './InteractionForm';
import { KIND_TONES } from './kinds';
import { useDeleteInteraction, useInteractions } from './hooks';
import type { InteractionScope } from './hooks';
import '@/assets/css/InteractionsSection.css';

const VISIBLE_COUNT = 5;
const LONG_SUMMARY = 110;

export default function InteractionsSection({ scope }: { scope: InteractionScope }) {
  const interactions = useInteractions(scope);
  const applications = useAllApplications();
  const contacts = useAllContacts();
  const companies = useAllCompanies();
  const remove = useDeleteInteraction();
  const [editingId, setEditingId] = useState<number>();
  const [formKey, setFormKey] = useState(0);
  const [closeEpoch, setCloseEpoch] = useState<Record<number, number>>({});
  const [adding, setAdding] = useState(false);
  const [showAll, setShowAll] = useState(false);
  const [expanded, setExpanded] = useState<Set<number>>(new Set());
  const [announcement, setAnnouncement] = useState({ message: '', count: 0 });
  const pendingFocus = useRef<string | null>(null);
  const announcementRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!announcement.message) return;
    announcementRef.current?.focus();
    const timer = setTimeout(() => setAnnouncement((previous) => ({ ...previous, message: '' })), 5000);
    return () => clearTimeout(timer);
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

  function relativeLabel(day: string) {
    return day === today ? 'Aujourd’hui' : formatRelative(day, new Date(`${today}T00:00:00Z`));
  }

  function closeOtherDeletes(id: number) {
    setCloseEpoch((previous) => {
      const next = { ...previous };
      for (const other of shown) if (other.id !== id) next[other.id] = (previous[other.id] ?? 0) + 1;
      return next;
    });
  }

  function describe(item: Interaction, index: number) {
    return `${INTERACTION_KIND_LABELS[item.kind].toLowerCase()} du ${formatDay(item.happened_on)}, ${index + 1} sur ${sorted.length}`;
  }

  const shown = showAll ? sorted : sorted.slice(0, VISIBLE_COUNT);
  const hiddenCount = sorted.length - shown.length;

  function toggleExpanded(id: number) {
    setExpanded((previous) => {
      const next = new Set(previous);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  }

  function toggleAdding() {
    pendingFocus.current = adding ? 'interaction-add-toggle' : 'interaction-add-panel';
    if (!adding) setAnnouncement((previous) => ({ ...previous, message: '' }));
    setAdding(!adding);
  }

  function handleDelete(id: number) {
    remove.mutate(id, { onSuccess: () => announce('Échange supprimé.') });
  }

  return (
    <>
      <Section
        title="Échanges"
        icon="MessagesSquare"
        action={
          <div className="interactions-section__tools">
            {sorted.length > 0 && <span className="interactions-section__count">{sorted.length}</span>}
            <Button
              id="interaction-add-toggle"
              variant="primary"
              icon={adding ? 'X' : 'Plus'}
              aria-expanded={adding}
              aria-controls="interaction-add-panel"
              onClick={toggleAdding}
            >
              {adding ? 'Fermer le formulaire' : 'Ajouter un échange'}
            </Button>
          </div>
        }
      >
        <LiveRegion ref={announcementRef} focusable className="interactions-section__announcement">
          <span key={announcement.count}>{announcement.message}</span>
        </LiveRegion>
        <div id="interaction-add-panel" hidden={!adding}>
          {adding && (
            <InteractionForm
              key={formKey}
              ariaLabel="Ajouter un échange"
              scope={scope}
              applications={applicationList}
              contacts={contactList}
              companyNames={companyNames}
              onCancel={toggleAdding}
              onSaved={() => {
                setFormKey((value) => value + 1);
                setAdding(false);
                announce('Échange ajouté.');
              }}
            />
          )}
        </div>
        <QueryState isPending={interactions.isPending} error={interactions.error} onRetry={() => void interactions.refetch()}>
          {sorted.length === 0 ? (
            adding ? null : <EmptyState icon="MessagesSquare" headingLevel={3} title="Aucun échange enregistré" description="Mails, appels, entretiens : ajoutez le premier avec le bouton « Ajouter un échange »." />
          ) : (
            <ol className="interactions-section__list">
              {shown.map((item, index) => (
                <li className={`interactions-section__item tone-${KIND_TONES[item.kind]}`} key={item.id} id={`interaction-${item.id}`}>
                  <span className="icon-pill icon-pill--sm interactions-section__pin" aria-hidden="true">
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
                          <span className="interactions-section__relative">{relativeLabel(item.happened_on)}</span>
                          <span className="interactions-section__absolute">{formatDay(item.happened_on)}</span>
                        </time>
                        {relatedLink(item)}
                      </div>
                      {item.summary && (
                        <div className="interactions-section__body">
                          <p id={`interaction-summary-${item.id}`} className={expanded.has(item.id) ? 'interactions-section__summary' : 'interactions-section__summary clamp-2'}>
                            {item.summary}
                          </p>
                          {item.summary.length > LONG_SUMMARY && (
                            <Button
                              variant="ghost"
                              aria-label={`${expanded.has(item.id) ? 'Réduire' : 'Voir tout'} le résumé de l’échange ${describe(item, index)}`}
                              aria-expanded={expanded.has(item.id)}
                              aria-controls={`interaction-summary-${item.id}`}
                              onClick={() => toggleExpanded(item.id)}
                            >
                              {expanded.has(item.id) ? 'Réduire' : 'Voir tout'}
                            </Button>
                          )}
                        </div>
                      )}
                      <div className="interactions-section__actions" onClickCapture={() => closeOtherDeletes(item.id)}>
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
                          key={`${item.id}-${closeEpoch[item.id] ?? 0}`}
                          label="Supprimer"
                          ariaLabel={`Supprimer l’échange ${describe(item, index)}`}
                          warning={`Supprimer l’échange ${describe(item, index)} ?`}
                          isPending={remove.isPending && remove.variables === item.id}
                          error={remove.isError && remove.variables === item.id ? remove.error : null}
                          onConfirm={() => handleDelete(item.id)}
                        />
                      </div>
                    </div>
                  )}
                </li>
              ))}
            </ol>
          )}
          {sorted.length > VISIBLE_COUNT && (
            <Button icon="ChevronDown" aria-expanded={showAll} onClick={() => setShowAll(!showAll)}>
              {showAll ? 'Réduire la liste' : `Voir les ${hiddenCount} autres`}
            </Button>
          )}
        </QueryState>
      </Section>
    </>
  );
}

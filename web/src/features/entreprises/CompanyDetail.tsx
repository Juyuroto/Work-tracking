'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import Button, { buttonClasses } from '@/components/ui/Button';
import CompanyAvatar from '@/components/ui/CompanyAvatar';
import ConfirmDelete from '@/components/ui/ConfirmDelete';
import Icon from '@/components/ui/Icon';
import LiveRegion from '@/components/ui/LiveRegion';
import NotFoundNotice from '@/components/ui/NotFoundNotice';
import QueryState from '@/components/ui/QueryState';
import Section from '@/components/ui/Section';
import StatTile from '@/components/ui/StatTile';
import StatusBadge from '@/components/ui/StatusBadge';
import { formatDay } from '@/lib/format';
import { APPLICATION_KIND_LABELS, APPLICATION_STATUS_LABELS, APPLICATION_STATUSES } from '@/lib/labels';
import { safeHttpUrl } from '@/lib/url';
import { APPLICATION_KIND_ICONS, APPLICATION_STATUS_ICONS } from '@/lib/visual';
import { useAllApplications } from '@/features/candidatures/hooks';
import ContactActions from '@/features/contacts/ContactActions';
import { useAllContacts } from '@/features/contacts/hooks';
import CompanyForm from './CompanyForm';
import { useCompany, useDeleteCompany } from './hooks';
import '@/assets/css/CompanyDetail.css';

const LIMIT = 5;

function limited<T>(items: T[], expanded: boolean) {
  return expanded ? items : items.slice(0, LIMIT);
}

export default function CompanyDetail({ id }: { id: number }) {
  const [isEditing, setIsEditing] = useState(false);
  const [announcement, setAnnouncement] = useState('');
  const editButton = useRef<HTMLButtonElement>(null);
  const completeButton = useRef<HTMLButtonElement>(null);
  const opener = useRef<HTMLButtonElement | null>(null);
  const [allApplications, setAllApplications] = useState(false);
  const [allContacts, setAllContacts] = useState(false);
  const panelRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (isEditing) panelRef.current?.querySelector<HTMLElement>('input, textarea, button')?.focus();
  }, [isEditing]);

  function closeEditor() {
    setIsEditing(false);
    requestAnimationFrame(() => (opener.current?.isConnected ? opener.current : editButton.current)?.focus());
  }

  function handleSaved() {
    setAnnouncement('Entreprise enregistrée.');
    closeEditor();
  }

  function openEditor(trigger: HTMLButtonElement | null) {
    opener.current = trigger;
    setAnnouncement('');
    setIsEditing(true);
  }
  const router = useRouter();
  const remove = useDeleteCompany(id);
  const company = useCompany(id, !remove.isSuccess);
  const applications = useAllApplications();
  const contacts = useAllContacts();
  const data = company.data;
  const website = data?.website ? safeHttpUrl(data.website) : undefined;
  const companyApplications = (applications.data ?? []).filter((item) => item.company_id === id);
  const companyContacts = (contacts.data ?? []).filter((item) => item.company_id === id);
  const statusCounts = APPLICATION_STATUSES.map((status) => ({
    status,
    count: companyApplications.filter((item) => item.status === status).length,
  })).filter(({ count }) => count > 0);
  const infos = data
    ? [
        { icon: 'MapPin', label: 'Ville', value: data.city },
        { icon: 'Briefcase', label: 'Secteur', value: data.sector },
        { icon: 'Users', label: 'Taille', value: data.size },
      ] as const
    : [];

  return (
    <QueryState
      isPending={company.isPending}
      error={company.error}
      onRetry={() => void company.refetch()}
      notFound={<NotFoundNotice what="Entreprise" backHref="/entreprises" backLabel="Retour aux entreprises" />}
    >
      {data && (
        <>
          <header className="company-detail__head">
            <CompanyAvatar name={data.name} size="md" />
            <div className="company-detail__identity">
              <h1 className="company-detail__name">{data.name}</h1>
              <ul className="meta-list">
                {infos.map(({ icon, value }) =>
                  value ? (
                    <li key={icon} className="meta">
                      <Icon name={icon} size="sm" />
                      {value}
                    </li>
                  ) : null,
                )}
              </ul>
            </div>
            <div className="company-detail__actions">
              <Button ref={editButton} icon="Pencil" aria-expanded={isEditing} aria-controls="panneau-entreprise" onClick={() => (isEditing ? closeEditor() : openEditor(editButton.current))}>
                Modifier
              </Button>
              <ConfirmDelete
                label="Supprimer"
                ariaLabel="Supprimer l’entreprise"
                warning="Supprimer cette entreprise supprime aussi ses candidatures et leurs échanges. Ses contacts sont conservés sans entreprise."
                isPending={remove.isPending}
                error={remove.error}
                onConfirm={() => remove.mutate(undefined, { onSuccess: () => router.replace('/entreprises') })}
              />
            </div>
          </header>

          <LiveRegion>{announcement}</LiveRegion>

          <div id="panneau-entreprise" ref={panelRef}>
            {isEditing && (
              <div className="card">
                <Section title="Modifier l’entreprise" icon="Pencil">
                  <CompanyForm company={data} onSaved={handleSaved} onCancel={closeEditor} />
                </Section>
              </div>
            )}
          </div>

          <div className="grid-tiles company-detail__tiles">
            <StatTile size="compact" label="Candidatures" value={companyApplications.length} icon="Briefcase" href="#candidatures" isLoading={applications.isPending} />
            {statusCounts.map(({ status, count }) => (
              <StatTile size="compact" key={status} label={APPLICATION_STATUS_LABELS[status]} value={count} icon={APPLICATION_STATUS_ICONS[status]} tone={status} />
            ))}
            <StatTile size="compact" label="Contacts" value={companyContacts.length} icon="Users" tone="info" href="#contacts" isLoading={contacts.isPending} />
          </div>

          <div className="company-detail__blocks">
            <div className="company-detail__main">
            <div className="card">
              <Section title="Infos" icon="Building2">
                <ul className="company-detail__infos">
                  {website && (
                    <li className="company-detail__info">
                      <Icon name="Globe" />
                      <a href={website} target="_blank" rel="noopener noreferrer" className="company-detail__site">
                        {website.replace(/^https?:\/\//, '')}
                        <Icon name="ExternalLink" size="sm" />
                        <span className="sr-only"> (nouvel onglet)</span>
                      </a>
                    </li>
                  )}
                  {infos.map(({ icon, label, value }) =>
                    value ? (
                      <li key={icon} className="company-detail__info">
                        <Icon name={icon} />
                        <span className="sr-only">{label} : </span>
                        {value}
                      </li>
                    ) : null,
                  )}
                  {data.notes && (
                    <li className="company-detail__info company-detail__notes measure">
                      <Icon name="FileText" />
                      <span className="sr-only">Notes : </span>
                      {data.notes}
                    </li>
                  )}
                </ul>
                {!website && !data.notes && infos.every(({ value }) => !value) && (
                  <p className="text-muted">
                    <button ref={completeButton} type="button" className="company-detail__link" onClick={() => openEditor(completeButton.current)}>Compléter la fiche</button>
                  </p>
                )}
              </Section>
            </div>

            <div className="card company-detail__anchor" id="candidatures">
              <Section
                title="Candidatures"
                icon="Briefcase"
                action={
                  <Link className={buttonClasses({ variant: 'ghost' })} href={`/candidatures/nouvelle?company_id=${id}`} aria-label="Ajouter une candidature">
                    <span className="button__label">
                      <Icon name="Plus" />
                      Ajouter
                    </span>
                  </Link>
                }
              >
                {companyApplications.length === 0 ? (
                  <p className="company-detail__empty">
                    <Icon name="Briefcase" />
                    Aucune candidature
                  </p>
                ) : (
                  <ul className="company-detail__list">
                    {limited(companyApplications, allApplications).map((item) => (
                      <li key={item.id} className="card card--sunken card--interactive">
                        <h3 className="company-detail__mini-title clamp-2">
                          <Link className="card__link" href={`/candidatures/${item.id}`}>
                            {item.title}
                          </Link>
                        </h3>
                        <StatusBadge kind="application" status={item.status} />
                        <p className="meta">
                          <Icon name={APPLICATION_KIND_ICONS[item.kind]} size="sm" />
                          {APPLICATION_KIND_LABELS[item.kind]}
                          {item.applied_on && (
                            <>
                              <Icon name="Calendar" size="sm" />
                              {formatDay(item.applied_on)}
                            </>
                          )}
                        </p>
                      </li>
                    ))}
                  </ul>
                )}
                {companyApplications.length > LIMIT && (
                  <Button variant="ghost" icon={allApplications ? 'ChevronDown' : 'ChevronRight'} aria-expanded={allApplications} onClick={() => setAllApplications(!allApplications)}>
                    {allApplications ? 'Réduire' : `Voir les ${companyApplications.length - LIMIT} autres`}
                  </Button>
                )}
              </Section>
            </div>
            </div>

            <div className="card company-detail__anchor" id="contacts">
              <Section
                title="Contacts"
                icon="Users"
                action={
                  <Link className={buttonClasses({ variant: 'ghost' })} href={`/contacts/nouveau?company_id=${id}`} aria-label="Ajouter un contact">
                    <span className="button__label">
                      <Icon name="Plus" />
                      Ajouter
                    </span>
                  </Link>
                }
              >
                {companyContacts.length === 0 ? (
                  <p className="company-detail__empty">
                    <Icon name="Users" />
                    Aucun contact
                  </p>
                ) : (
                  <ul className="company-detail__list">
                    {limited(companyContacts, allContacts).map((item) => (
                      <li key={item.id} className="card card--sunken card--interactive company-detail__contact">
                        <CompanyAvatar name={item.name} size="md" />
                        <div className="company-detail__contact-text">
                          <h3 className="company-detail__mini-title">
                            <Link className="card__link" href={`/contacts/${item.id}`}>
                              {item.name}
                            </Link>
                          </h3>
                          {item.role && <p className="meta">{item.role}</p>}
                        </div>
                        <div className="company-detail__contact-actions card__action">
                          <ContactActions contact={item} />
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
                {companyContacts.length > LIMIT && (
                  <Button variant="ghost" icon={allContacts ? 'ChevronDown' : 'ChevronRight'} aria-expanded={allContacts} onClick={() => setAllContacts(!allContacts)}>
                    {allContacts ? 'Réduire' : `Voir les ${companyContacts.length - LIMIT} autres`}
                  </Button>
                )}
              </Section>
            </div>
          </div>

        </>
      )}
    </QueryState>
  );
}

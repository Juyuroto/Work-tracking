'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import Badge from '@/components/ui/Badge';
import Button from '@/components/ui/Button';
import CompanyAvatar from '@/components/ui/CompanyAvatar';
import ConfirmDelete from '@/components/ui/ConfirmDelete';
import Icon from '@/components/ui/Icon';
import NotFoundNotice from '@/components/ui/NotFoundNotice';
import QueryState from '@/components/ui/QueryState';
import ScoreRing from '@/components/ui/ScoreRing';
import StatTile from '@/components/ui/StatTile';
import StatusBadge from '@/components/ui/StatusBadge';
import InteractionsSection from '@/features/echanges/InteractionsSection';
import { useInteractions } from '@/features/echanges/hooks';
import { useCompany } from '@/features/entreprises/hooks';
import type { IconName } from '@/lib/icons';
import { APPLICATION_KIND_LABELS } from '@/lib/labels';
import { formatDay, todayInParis } from '@/lib/format';
import { safeHttpUrl } from '@/lib/url';
import { APPLICATION_KIND_ICONS } from '@/lib/visual';
import ApplicationForm from './ApplicationForm';
import { useApplication, useDeleteApplication, useLinkedOffer } from './hooks';
import { actionDueState } from './kanban';
import '@/assets/css/ApplicationDetail.css';

interface BlockProps {
  icon: IconName;
  title: string;
  wide?: boolean;
  id?: string;
  children: ReactNode;
}

function Block({ icon, title, wide = false, id, children }: BlockProps) {
  return (
    <section className={wide ? 'card application-block application-block--wide' : 'card application-block'} id={id}>
      <h2 className="application-block__title">
        <Icon name={icon} className="application-block__icon" />
        {title}
      </h2>
      {children}
    </section>
  );
}

function Missing() {
  return <span className="application-block__missing">Non renseigné</span>;
}

export default function ApplicationDetail({ id }: { id: number }) {
  const router = useRouter();
  const remove = useDeleteApplication(id);
  const application = useApplication(id, !remove.isSuccess);
  const data = application.data;
  const company = useCompany(data?.company_id ?? 0, data !== undefined);
  const offer = useLinkedOffer(data?.offer_id);
  const interactions = useInteractions({ applicationId: id });
  const url = data?.url ? safeHttpUrl(data.url) : undefined;
  const offerUrl = offer.data ? safeHttpUrl(offer.data.url) : undefined;
  const website = company.data?.website ? safeHttpUrl(company.data.website) : undefined;
  const dueState = data ? actionDueState(data.next_action_on, todayInParis()) : null;
  const [isEditing, setIsEditing] = useState(false);
  const editRegion = useRef<HTMLDivElement>(null);
  const editButton = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (isEditing) editRegion.current?.querySelector<HTMLElement>('input, select, textarea')?.focus();
  }, [isEditing]);

  function stopEditing() {
    setIsEditing(false);
    requestAnimationFrame(() => editButton.current?.focus());
  }

  return (
    <QueryState
      isPending={application.isPending}
      error={application.error}
      onRetry={() => void application.refetch()}
      notFound={<NotFoundNotice what="Candidature" backHref="/candidatures" backLabel="Retour aux candidatures" />}
    >
      {data && (
        <div className="application-detail">
          <header className="application-detail__head">
            <div className="application-detail__identity">
              <CompanyAvatar name={company.data?.name ?? data.title} size="md" />
              <div className="application-detail__text">
                <div className="application-detail__titleline">
                  <h1 className="application-detail__title">{data.title}</h1>
                  <div className="application-detail__status">
                    <StatusBadge kind="application" status={data.status} />
                  </div>
                </div>
                <p className="application-detail__meta">
                  {company.data && (
                    <Link className="application-detail__company" href={`/entreprises/${data.company_id}`}>
                      <Icon name="Building2" size="sm" />
                      {company.data.name}
                    </Link>
                  )}
                  <span className="application-detail__kind">
                    <Icon name={APPLICATION_KIND_ICONS[data.kind]} size="sm" />
                    {APPLICATION_KIND_LABELS[data.kind]}
                  </span>
                </p>
              </div>
            </div>
            <div className="application-detail__actions">
              {!isEditing && (
                <Button ref={editButton} variant="primary" icon="Pencil" onClick={() => setIsEditing(true)}>
                  Modifier
                </Button>
              )}
              <ConfirmDelete
                label="Supprimer"
                ariaLabel="Supprimer la candidature"
                warning="Supprimer cette candidature supprime aussi ses échanges."
                isPending={remove.isPending}
                error={remove.error}
                onConfirm={() => remove.mutate(undefined, { onSuccess: () => router.replace('/candidatures') })}
              />
            </div>
          </header>

          <div className="application-detail__tiles">
            <StatTile label="Date d’envoi" value={data.applied_on ? formatDay(data.applied_on) : '—'} icon="Send" tone="envoyee" />
            <StatTile label="Prochaine action" value={data.next_action_on ? formatDay(data.next_action_on) : '—'} icon={dueState === 'overdue' ? 'TriangleAlert' : dueState ? 'AlarmClock' : 'CalendarClock'} tone={dueState === 'overdue' ? 'danger' : dueState ? 'warning' : 'info'}>
              {dueState === 'overdue' && <Badge tone="danger" icon="TriangleAlert">En retard</Badge>}
              {dueState === 'today' && <Badge tone="warning" icon="AlarmClock">À faire</Badge>}
            </StatTile>
            <StatTile label="Échanges" value={interactions.data?.length} icon="MessagesSquare" tone="accent" href="#echanges" isLoading={interactions.isPending} />
          </div>

          {isEditing && (
            <div className="application-detail__edit" ref={editRegion}>
              <Block icon="Pencil" title="Modifier la candidature" wide>
                <ApplicationForm application={data} onSaved={stopEditing} onCancel={stopEditing} />
              </Block>
            </div>
          )}

          <div className={isEditing ? 'application-detail__layout application-detail__layout--editing' : 'application-detail__layout'}>
            {!isEditing && (
              <div className="application-detail__side">
              <Block icon="CalendarClock" title="Suivi">
                <ul className="application-block__facts">
                  <li>
                    <Icon name="Send" size="sm" />
                    {data.applied_on ? `Envoyée le ${formatDay(data.applied_on)}` : 'Pas encore envoyée'}
                  </li>
                  {data.cv_version && (
                    <li>
                      <Icon name="FileText" size="sm" />
                      CV : {data.cv_version}
                    </li>
                  )}
                  {data.next_action && (
                    <li>
                      <Icon name="CalendarClock" size="sm" />
                      {data.next_action}
                    </li>
                  )}
                </ul>
                {data.notes && <p className="measure application-block__notes">{data.notes}</p>}
              </Block>
              {(url || offer.data) && (
                <Block icon="Search" title="Offre d’origine">
                  {offer.data && (
                    <div className="application-block__row">
                      {offer.data.score !== undefined && <ScoreRing score={offer.data.score} />}
                      <p className="application-block__strong">{offer.data.title}</p>
                    </div>
                  )}
                  <div className="application-block__links">
                    {offerUrl && (
                      <a className="application-link" href={offerUrl} target="_blank" rel="noopener noreferrer">
                        <Icon name="ExternalLink" size="sm" />
                        Annonce<span className="sr-only"> (nouvel onglet)</span>
                      </a>
                    )}
                    {url && url !== offerUrl && (
                      <a className="application-link" href={url} target="_blank" rel="noopener noreferrer">
                        <Icon name="ExternalLink" size="sm" />
                        Voir l’offre<span className="sr-only"> (nouvel onglet)</span>
                      </a>
                    )}
                  </div>
                </Block>
              )}
              <Block icon="Building2" title="Entreprise">
                {company.data ? (
                  <>
                    <div className="application-block__row">
                      <CompanyAvatar name={company.data.name} />
                      <Link className="application-block__strong" href={`/entreprises/${data.company_id}`}>
                        {company.data.name}
                      </Link>
                    </div>
                    <ul className="application-block__facts">
                      {company.data.city && (
                        <li>
                          <Icon name="MapPin" size="sm" />
                          {company.data.city}
                        </li>
                      )}
                      {company.data.sector && (
                        <li>
                          <Icon name="Briefcase" size="sm" />
                          {company.data.sector}
                        </li>
                      )}
                      {website && (
                        <li>
                          <Icon name="Globe" size="sm" />
                          <a href={website} target="_blank" rel="noopener noreferrer">
                            Site web<span className="sr-only"> (nouvel onglet)</span>
                          </a>
                        </li>
                      )}
                    </ul>
                  </>
                ) : (
                  <Missing />
                )}
              </Block>
              </div>
            )}
              <div className="application-detail__main" id="echanges">
                <InteractionsSection scope={{ applicationId: id }} />
              </div>
            </div>
            {!isEditing && data.cover_letter && (
              <details className="card application-letter">
                <summary className="application-letter__summary">
                  <Icon name="PenLine" className="application-block__icon" />
                  Lettre de motivation
                  <Icon name="ChevronDown" size="sm" className="application-letter__chevron" />
                </summary>
                <p className="measure application-block__letter">{data.cover_letter}</p>
              </details>
            )}
        </div>
      )}
    </QueryState>
  );
}

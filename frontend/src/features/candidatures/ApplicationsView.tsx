'use client';

import { useState } from 'react';
import PageHeader from '@/components/layout/PageHeader';
import ButtonLink from '@/components/ui/ButtonLink';
import EmptyState from '@/components/ui/EmptyState';
import Icon from '@/components/ui/Icon';
import QueryState from '@/components/ui/QueryState';
import Skeleton from '@/components/ui/Skeleton';
import StatTile from '@/components/ui/StatTile';
import { useAllCompanies } from '@/features/entreprises/hooks';
import type { Application, ApplicationStatus } from '@/lib/api/types';
import { todayInParis } from '@/lib/format';
import { APPLICATION_STATUS_LABELS, APPLICATION_STATUSES } from '@/lib/labels';
import { APPLICATION_STATUS_ICONS } from '@/lib/visual';
import { useAllApplications } from './hooks';
import { isDue } from './kanban';
import KanbanBoard from './KanbanBoard';
import '@/assets/css/ApplicationsView.css';

const ACTIVE_STATUSES: ApplicationStatus[] = ['a_postuler', 'envoyee', 'relancee', 'entretien'];

function countBy(applications: Application[], statuses: ApplicationStatus[]): number {
  return applications.filter((item) => statuses.includes(item.status)).length;
}

export default function ApplicationsView() {
  const applications = useAllApplications();
  const companies = useAllCompanies();
  const [statusFilter, setStatusFilter] = useState<ApplicationStatus | ''>('');
  const companyNames = new Map((companies.data ?? []).map((item) => [item.id, item.name]));
  const data = applications.data ?? [];
  const today = todayInParis();
  const dueCount = data.filter((item) => !['refus', 'sans_reponse'].includes(item.status) && isDue(item.next_action_on, today)).length;
  const counts = Object.fromEntries(APPLICATION_STATUSES.map((status) => [status, countBy(data, [status])])) as Record<ApplicationStatus, number>;

  return (
    <>
      <PageHeader title="Candidatures" icon="Kanban">
        <ButtonLink variant="primary" icon="Plus" href="/candidatures/nouvelle">
          Nouvelle candidature
        </ButtonLink>
      </PageHeader>
      <QueryState isPending={applications.isPending} error={applications.error} onRetry={() => void applications.refetch()}
        skeleton={
          <div className="grid-cards" aria-hidden="true">
            <Skeleton shape="card" count={3} />
          </div>
        }
      >
        {data.length === 0 ? (
          <EmptyState icon="Kanban" title="Aucune candidature" description="Ajoutez la première pour lancer le suivi.">
            <ButtonLink variant="primary" icon="Plus" href="/candidatures/nouvelle">
              Nouvelle candidature
            </ButtonLink>
          </EmptyState>
        ) : (
          <>
            <ul className="applications-view__stats" aria-label="Chiffres clés">
              <li>
                <StatTile label="Total" value={data.length} icon="Kanban" tone="accent" size="compact" />
              </li>
              <li>
                <StatTile label="Actives" value={countBy(data, ACTIVE_STATUSES)} icon="Send" tone="envoyee" size="compact" />
              </li>
              <li>
                <StatTile label="À faire" value={dueCount} icon="AlarmClock" tone="warning" size="compact" />
              </li>
              <li>
                <StatTile label="Entretiens" value={counts.entretien} icon="CalendarClock" tone="entretien" size="compact" />
              </li>
              <li>
                <StatTile label="Offres reçues" value={counts.offre} icon="PartyPopper" tone="offre" size="compact" />
              </li>
              <li>
                <StatTile label="Refus" value={counts.refus} icon="CircleX" tone="refus" size="compact" />
              </li>
            </ul>
            <div className="applications-view__filter" role="group" aria-label="Afficher">
              <button
                type="button"
                className="applications-view__chip"
                aria-pressed={statusFilter === ''}
                onClick={() => setStatusFilter('')}
              >
                <Icon name="Kanban" size="sm" />
                Tous
                <span className="applications-view__chip-count">{data.length}</span>
              </button>
              {APPLICATION_STATUSES.map((status) => (
                <button
                  key={status}
                  type="button"
                  className={`applications-view__chip tone-${status}`}
                  aria-pressed={statusFilter === status}
                  onClick={() => setStatusFilter(status)}
                >
                  <Icon name={APPLICATION_STATUS_ICONS[status]} size="sm" />
                  {APPLICATION_STATUS_LABELS[status]}
                  <span className="applications-view__chip-count">{counts[status]}</span>
                </button>
              ))}
            </div>
            <KanbanBoard applications={data} companyNames={companyNames} statusFilter={statusFilter} />
          </>
        )}
      </QueryState>
    </>
  );
}

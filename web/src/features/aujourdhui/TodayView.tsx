'use client';

import PageHeader from '@/components/layout/PageHeader';
import ButtonLink from '@/components/ui/ButtonLink';
import EmptyState from '@/components/ui/EmptyState';
import Notice from '@/components/ui/Notice';
import QueryState from '@/components/ui/QueryState';
import Section from '@/components/ui/Section';
import Skeleton from '@/components/ui/Skeleton';
import StatTile from '@/components/ui/StatTile';
import StatusBadge from '@/components/ui/StatusBadge';
import { useAllCompanies } from '@/features/entreprises/hooks';
import { formatDay, todayInParis } from '@/lib/format';
import { APPLICATION_KIND_LABELS } from '@/lib/labels';
import { APPLICATION_KIND_ICONS } from '@/lib/visual';
import ApplicationRows from './ApplicationRows';
import type { ApplicationRow } from './ApplicationRows';
import { useApplicationsToApply, useDashboard, useLatestRun } from './hooks';
import NewOffersList from './NewOffersList';
import TodayRun from './TodayRun';
import StatusCounts from './StatusCounts';
import { activeCount, followupUrgency, hasNothingToDo, statusCounts, totalCount } from './summary';
import '@/assets/css/TodayView.css';

const LIST_LIMIT = 5;

function moreLink(href: string, label: string, total?: number) {
  if (total !== undefined && total <= LIST_LIMIT) return undefined;
  return (
    <ButtonLink href={href} icon="ArrowRight">
      {label}
    </ButtonLink>
  );
}

export default function TodayView() {
  const dashboard = useDashboard();
  const latestRun = useLatestRun();
  const applications = useApplicationsToApply();
  const companies = useAllCompanies();
  const companyNames = new Map((companies.data ?? []).map((item) => [item.id, item.name]));
  const data = dashboard.data;
  const toApply = applications.data ?? [];
  const counts = statusCounts(data?.applications_by_status ?? {});
  const run = latestRun.data;
  const today = todayInParis();
  const shownOffers = data?.new_offers.slice(0, LIST_LIMIT) ?? [];

  const followupRows: ApplicationRow[] = (data?.due_followups ?? []).slice(0, LIST_LIMIT).map((item) => {
    const urgency = followupUrgency(item.next_action_on, today);
    const date = item.next_action_on ? formatDay(item.next_action_on) : '';
    return {
      id: item.id,
      title: item.title,
      company: companyNames.get(item.company_id),
      icon: urgency === 'overdue' ? 'TriangleAlert' : 'CalendarClock',
      detail: [urgency === 'overdue' ? 'En retard' : 'Aujourd’hui', item.next_action, date].filter(Boolean).join(' · '),
      tone: urgency === 'overdue' ? 'danger' : 'warning',
      badge: <StatusBadge kind="application" status={item.status} compact />,
    };
  });
  const toApplyRows: ApplicationRow[] = toApply.slice(0, LIST_LIMIT).map((item) => ({
    id: item.id,
    title: item.title,
    company: companyNames.get(item.company_id),
    icon: APPLICATION_KIND_ICONS[item.kind],
    detail: APPLICATION_KIND_LABELS[item.kind],
    tone: 'neutral',
  }));

  return (
    <>
      <PageHeader icon="LayoutDashboard" title="Aujourd’hui" description={formatDay(today)} />
      <QueryState
        isPending={dashboard.isPending}
        error={dashboard.error}
        onRetry={() => void dashboard.refetch()}
        skeleton={
          <div className="today-view__tiles" aria-hidden="true">
            <Skeleton shape="tile" count={4} />
          </div>
        }
      >
        {data && (
          <div className="today-view">
            {(applications.isError || companies.isError) && (
              <Notice tone="danger">Impossible de charger les candidatures ou les entreprises : certaines sections peuvent être incomplètes.</Notice>
            )}
            <div className="today-view__tiles">
              <StatTile
                size="hero"
                tone="accent"
                icon="Sparkles"
                label="Offres à examiner"
                value={data.new_offers.length}
                href="/offres"
              />
              <StatTile tone="warning" icon="BellRing" label="Relances dues" value={data.due_followups.length} href="/candidatures" />
              <StatTile
                tone="a_postuler"
                icon="PenLine"
                label="À postuler"
                value={applications.isSuccess ? toApply.length : undefined}
                isLoading={applications.isPending}
                href="/candidatures"
              />
              <StatTile tone="success" icon="Kanban" label="Candidatures actives" value={activeCount(counts)} href="/candidatures" />
            </div>
            {applications.isSuccess && hasNothingToDo(data.new_offers.length, data.due_followups.length, toApply.length) && (
              <EmptyState icon="CircleCheckBig" title="Tout est à jour" description="Aucune offre à examiner, aucune relance due, aucune candidature à envoyer.">
                <ButtonLink href="/offres" icon="Search">
                  Parcourir les offres
                </ButtonLink>
              </EmptyState>
            )}
            <div className="today-view__cols">
              <Section
                icon="Sparkles"
                title={`Offres à examiner (${data.new_offers.length})`}
                action={moreLink('/offres', 'Voir tout', data.new_offers.length)}
              >
                {data.new_offers.length === 0 ? (
                  <p className="today-view__none">Aucune nouvelle offre au-dessus du seuil de notification.</p>
                ) : (
                  <NewOffersList offers={shownOffers} />
                )}
              </Section>
              <div className="today-view__col">
                <Section icon="BellRing" title={`Relances dues (${data.due_followups.length})`} action={moreLink('/candidatures', 'Voir tout', data.due_followups.length)}>
                  {followupRows.length === 0 ? (
                    <p className="today-view__none">Aucune relance due aujourd’hui.</p>
                  ) : (
                    <ApplicationRows rows={followupRows} />
                  )}
                </Section>
                <Section
                  icon="PenLine"
                  title={`À postuler${applications.isSuccess ? ` (${toApply.length})` : ''}`}
                  action={applications.isSuccess ? moreLink('/candidatures', 'Voir tout', toApply.length) : undefined}
                >
                  {applications.isPending ? (
                    <div className="today-view__skeleton" aria-hidden="true">
                      <Skeleton shape="line" count={3} />
                    </div>
                  ) : applications.isError ? (
                    <Notice tone="danger">Impossible de charger les candidatures à postuler.</Notice>
                  ) : toApplyRows.length === 0 ? (
                    <p className="today-view__none">Aucune candidature en attente d’envoi.</p>
                  ) : (
                    <ApplicationRows rows={toApplyRows} />
                  )}
                </Section>
              </div>
              <div className="today-view__col">
                <Section icon="Bot" title="Dernier passage de l’agent" action={moreLink('/activite', 'Activité')}>
                  {latestRun.isPending ? (
                    <div className="today-view__skeleton" aria-hidden="true">
                      <Skeleton shape="card" />
                    </div>
                  ) : latestRun.isError ? (
                    <Notice tone="danger">Impossible de charger le dernier passage de l’agent.</Notice>
                  ) : run ? (
                    <TodayRun run={run} />
                  ) : (
                    <p className="today-view__none">L’agent n’a pas encore effectué de passage.</p>
                  )}
                </Section>
                <Section icon="Kanban" title={`Candidatures par statut (${totalCount(counts)})`} action={moreLink('/candidatures', 'Tableau')}>
                  <StatusCounts counts={counts} />
                </Section>
              </div>
            </div>
          </div>
        )}
      </QueryState>
    </>
  );
}

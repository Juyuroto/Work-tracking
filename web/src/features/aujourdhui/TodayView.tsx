'use client';

import Link from 'next/link';
import PageHeader from '@/components/layout/PageHeader';
import Badge from '@/components/ui/Badge';
import Notice from '@/components/ui/Notice';
import EntityList from '@/components/ui/EntityList';
import LiveRegion from '@/components/ui/LiveRegion';
import QueryState from '@/components/ui/QueryState';
import Section from '@/components/ui/Section';
import { useAllApplications } from '@/features/candidatures/hooks';
import StatusBadge from '@/features/candidatures/StatusBadge';
import { useAllCompanies } from '@/features/entreprises/hooks';
import { formatDateTime, formatDay, todayInParis } from '@/lib/format';
import { APPLICATION_KIND_LABELS, RUN_KIND_LABELS, RUN_STATUS_LABELS } from '@/lib/labels';
import { useDashboard, useLatestRun } from './hooks';
import NewOffersList from './NewOffersList';
import StatusCounts from './StatusCounts';
import { hasNothingToDo, runSummary, statusCounts, totalCount } from './summary';
import '@/assets/css/TodayView.css';

export default function TodayView() {
  const dashboard = useDashboard();
  const latestRun = useLatestRun();
  const applications = useAllApplications();
  const companies = useAllCompanies();
  const companyNames = new Map((companies.data ?? []).map((item) => [item.id, item.name]));
  const data = dashboard.data;
  const toApply = (applications.data ?? []).filter((item) => item.status === 'a_postuler');
  const counts = statusCounts(data?.applications_by_status ?? {});
  const run = latestRun.data;

  return (
    <>
      <PageHeader title="Aujourd’hui" description={formatDay(todayInParis())} />
      <QueryState isPending={dashboard.isPending} error={dashboard.error} onRetry={() => void dashboard.refetch()}>
        {data && (
          <>
            {(applications.isError || companies.isError) && (
              <Notice tone="danger">Impossible de charger les candidatures ou les entreprises : certaines sections peuvent être incomplètes.</Notice>
            )}
            {!applications.isPending && hasNothingToDo(data.new_offers.length, data.due_followups.length, toApply.length) && (
              <p className="today-view__empty">Rien à traiter pour le moment : aucune offre à examiner, aucune relance due, aucune candidature à envoyer.</p>
            )}
            <div className="today-view__grid">
              <Section title={`Offres à examiner (${data.new_offers.length})`} action={<Link href="/offres">Voir toutes les offres</Link>}>
                {data.new_offers.length === 0 ? (
                  <p>Aucune nouvelle offre au-dessus du seuil de notification.</p>
                ) : (
                  <NewOffersList offers={data.new_offers} />
                )}
              </Section>
              <Section title={`Relances dues (${data.due_followups.length})`}>
                {data.due_followups.length === 0 ? (
                  <p>Aucune relance due aujourd’hui.</p>
                ) : (
                  <EntityList
                    items={data.due_followups.map((item) => ({
                      key: item.id,
                      href: `/candidatures/${item.id}`,
                      title: item.title,
                      meta: [
                        companyNames.get(item.company_id),
                        item.next_action,
                        item.next_action_on && `prévue le ${formatDay(item.next_action_on)}`,
                      ]
                        .filter(Boolean)
                        .join(' · '),
                      badge: <StatusBadge status={item.status} />,
                    }))}
                  />
                )}
              </Section>
              <Section title={`À postuler (${toApply.length})`}>
                {applications.isPending ? (
                  <LiveRegion>Chargement…</LiveRegion>
                ) : toApply.length === 0 ? (
                  <p>Aucune candidature en attente d’envoi.</p>
                ) : (
                  <EntityList
                    items={toApply.map((item) => ({
                      key: item.id,
                      href: `/candidatures/${item.id}`,
                      title: item.title,
                      meta: [companyNames.get(item.company_id), APPLICATION_KIND_LABELS[item.kind]].filter(Boolean).join(' · '),
                    }))}
                  />
                )}
              </Section>
              <Section title="Dernier passage de l’agent" action={<Link href="/activite">Voir l’activité</Link>}>
                {latestRun.isPending ? (
                  <LiveRegion>Chargement…</LiveRegion>
                ) : run ? (
                  <div className="today-view__run">
                    <p>
                      {RUN_KIND_LABELS[run.kind]} · {formatDateTime(run.started_at)}{' '}
                      {run.status ? (
                        <Badge tone={run.status === 'ok' ? 'success' : run.status === 'partiel' ? 'warning' : 'danger'}>{RUN_STATUS_LABELS[run.status]}</Badge>
                      ) : (
                        <Badge tone="info">En cours</Badge>
                      )}
                    </p>
                    <p>{runSummary(run)}</p>
                    {run.error && <p className="today-view__error">Erreur : {run.error}</p>}
                  </div>
                ) : (
                  <p>L’agent n’a pas encore effectué de passage.</p>
                )}
              </Section>
            </div>
            <Section title={`Candidatures par statut (${totalCount(counts)})`} action={<Link href="/candidatures">Ouvrir le tableau</Link>}>
              <StatusCounts counts={counts} />
            </Section>
          </>
        )}
      </QueryState>
    </>
  );
}

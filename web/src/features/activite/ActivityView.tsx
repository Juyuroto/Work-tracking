'use client';

import PageHeader from '@/components/layout/PageHeader';
import EmptyState from '@/components/ui/EmptyState';
import Icon from '@/components/ui/Icon';
import LiveRegion from '@/components/ui/LiveRegion';
import LoadMore from '@/components/ui/LoadMore';
import QueryState from '@/components/ui/QueryState';
import Skeleton from '@/components/ui/Skeleton';
import StatTile from '@/components/ui/StatTile';
import { RUN_KIND_LABELS } from '@/lib/labels';
import { RUN_KIND_ICONS } from '@/lib/visual';
import { useAgentRuns } from './hooks';
import RunCard from './RunCard';
import { relativeTime, runStats } from './runs';
import '@/assets/css/ActivityView.css';

const loadingSkeleton = (
  <div className="activity-view__skeleton" aria-hidden="true">
    <div className="grid-tiles">
      <Skeleton shape="tile" count={4} />
    </div>
    <div className="grid-cards">
      <Skeleton shape="card" count={3} />
    </div>
  </div>
);

export default function ActivityView() {
  const { runs, isPending, error, isFetchNextPageError, isFetchingNextPage, hasNextPage, fetchNextPage, refetch } = useAgentRuns();
  const stats = runStats(runs);
  const isEmpty = !isPending && !error && runs.length === 0;
  return (
    <>
      <PageHeader title="Activité" icon="Activity" description="Passages de l’agent, du plus récent au plus ancien." />
      <LiveRegion>{isEmpty ? 'Aucun passage pour le moment.' : null}</LiveRegion>
      <QueryState isPending={isPending} error={isFetchNextPageError ? null : error} onRetry={() => void refetch()} skeleton={loadingSkeleton}>
        {isEmpty ? (
          <EmptyState icon="Activity" title="Aucun passage" description="L’agent de veille n’a pas encore tourné." />
        ) : (
          <div className="activity-view">
            <div className="grid-tiles">
              <StatTile label="Passages chargés" value={stats.count} icon="Activity" tone="accent" size="compact" />
              <StatTile label="Offres ajoutées" value={stats.added} icon="Sparkles" tone="success" size="compact" />
              {stats.successRate !== null && (
                <StatTile
                  label="Succès (%)"
                  value={stats.successRate}
                  size="compact"
                  icon={stats.successRate === 100 ? 'CircleCheck' : 'TriangleAlert'}
                  tone={stats.successRate === 100 ? 'success' : stats.successRate >= 50 ? 'warning' : 'danger'}
                />
              )}
              {stats.last && (
                <div className="activity-view__last">
                  <span className="icon-pill icon-pill--sm tone-info">
                    <Icon name={RUN_KIND_ICONS[stats.last.kind]} size="sm" />
                  </span>
                  <span className="activity-view__last-value">{relativeTime(stats.last.started_at)}</span>
                  <span className="activity-view__last-label">Dernier passage · {RUN_KIND_LABELS[stats.last.kind].toLowerCase()}</span>
                </div>
              )}
            </div>
            <ul className="grid-cards">
              {runs.map((run) => (
                <li key={run.id}>
                  <RunCard run={run} />
                </li>
              ))}
            </ul>
            <LoadMore
              hasNextPage={hasNextPage}
              isFetching={isFetchingNextPage}
              error={isFetchNextPageError ? error : null}
              onLoadMore={() => void fetchNextPage()}
            />
          </div>
        )}
      </QueryState>
    </>
  );
}

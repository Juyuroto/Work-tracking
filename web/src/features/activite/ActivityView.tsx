'use client';

import PageHeader from '@/components/layout/PageHeader';
import LiveRegion from '@/components/ui/LiveRegion';
import LoadMore from '@/components/ui/LoadMore';
import QueryState from '@/components/ui/QueryState';
import { useAgentRuns } from './hooks';
import RunCard from './RunCard';
import '@/assets/css/ActivityView.css';

export default function ActivityView() {
  const { runs, isPending, error, isFetchNextPageError, isFetchingNextPage, hasNextPage, fetchNextPage, refetch } = useAgentRuns();
  return (
    <>
      <PageHeader title="Activité" description="Passages de l’agent, du plus récent au plus ancien." />
      <LiveRegion>{!isPending && !error && runs.length === 0 ? 'Aucun passage pour le moment.' : null}</LiveRegion>
      <QueryState isPending={isPending} error={isFetchNextPageError ? null : error} onRetry={() => void refetch()}>
        
        <ul className="activity-view__list">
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
      </QueryState>
    </>
  );
}

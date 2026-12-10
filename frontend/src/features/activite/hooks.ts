import { useInfiniteQuery } from '@tanstack/react-query';
import { api } from '@/lib/api/client';
import { unwrap } from '@/lib/api/request';
import { flattenPages, nextPageParam } from '@/lib/pagination';

const RUNS_PAGE_SIZE = 20;

export function useAgentRuns() {
  const query = useInfiniteQuery({
    queryKey: ['agent-runs', 'list'],
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam }) =>
      unwrap(api.GET('/api/v1/agent-runs', { params: { query: { limit: RUNS_PAGE_SIZE, cursor: pageParam } } })),
    getNextPageParam: nextPageParam,
  });
  return { ...query, runs: flattenPages(query.data?.pages) };
}

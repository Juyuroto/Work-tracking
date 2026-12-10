import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { QueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api/client';
import { ApiError } from '@/lib/api/errors';
import { unwrap } from '@/lib/api/request';
import type { AgentRun } from '@/lib/api/types';
import { flattenPages, nextPageParam } from '@/lib/pagination';
import { runRequestState } from './runRequest.ts';

const RUNS_PAGE_SIZE = 20;
const POLL_MS = 15_000;
const REQUEST_KEY = ['run-requests', 'latest'];
const LATEST_RUN_KEY = ['agent-runs', 'latest'];

type LatestRequest = Awaited<ReturnType<typeof fetchLatestRequest>>;

export function useAgentRuns() {
  const queryClient = useQueryClient();
  const query = useInfiniteQuery({
    queryKey: ['agent-runs', 'list'],
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam }) =>
      unwrap(api.GET('/api/v1/agent-runs', { params: { query: { limit: RUNS_PAGE_SIZE, cursor: pageParam } } })),
    getNextPageParam: nextPageParam,
    refetchInterval: () => pollInterval(queryClient),
  });
  return { ...query, runs: flattenPages(query.data?.pages) };
}

async function fetchLatestRequest() {
  try {
    return await unwrap(api.GET('/api/v1/runs/requests/latest'));
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) return null;
    throw error;
  }
}

function pollInterval(queryClient: QueryClient) {
  const state = currentState(queryClient);
  return state === 'idle' || state === 'stale' ? false : POLL_MS;
}

function currentState(queryClient: QueryClient) {
  return runRequestState(
    queryClient.getQueryData<LatestRequest>(REQUEST_KEY),
    queryClient.getQueryData<AgentRun | null>(LATEST_RUN_KEY),
    Date.now(),
  );
}

export function useRunRequestStatus() {
  const queryClient = useQueryClient();
  const refetchInterval = () => pollInterval(queryClient);
  const request = useQuery({ queryKey: REQUEST_KEY, queryFn: fetchLatestRequest, refetchInterval });
  useQuery({
    queryKey: LATEST_RUN_KEY,
    queryFn: async () => (await unwrap(api.GET('/api/v1/agent-runs', { params: { query: { limit: 1 } } }))).items[0] ?? null,
    refetchInterval,
  });
  return { state: currentState(queryClient), isPending: request.isPending, error: request.error, updatedAt: request.dataUpdatedAt };
}

export function useRequestRun() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => unwrap(api.POST('/api/v1/runs/requests')),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: REQUEST_KEY }),
  });
}

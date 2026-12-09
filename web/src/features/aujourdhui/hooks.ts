import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api/client';
import { unwrap } from '@/lib/api/request';
import { collectPages } from '@/lib/pagination';

const MAX_LIMIT = 200;

export function useDashboard() {
  return useQuery({ queryKey: ['dashboard'], queryFn: () => unwrap(api.GET('/api/v1/dashboard')) });
}

export function useLatestRun() {
  return useQuery({
    queryKey: ['agent-runs', 'latest'],
    queryFn: async () => (await unwrap(api.GET('/api/v1/agent-runs', { params: { query: { limit: 1 } } }))).items[0] ?? null,
  });
}

export function useApplicationsToApply() {
  return useQuery({
    queryKey: ['applications', 'to-apply'],
    queryFn: () =>
      collectPages((cursor) =>
        unwrap(api.GET('/api/v1/applications', { params: { query: { status: 'a_postuler', limit: MAX_LIMIT, cursor } } })),
      ),
  });
}

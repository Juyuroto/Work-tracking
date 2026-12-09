import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api/client';
import { unwrap } from '@/lib/api/request';

export function useDashboard() {
  return useQuery({ queryKey: ['dashboard'], queryFn: () => unwrap(api.GET('/api/v1/dashboard')) });
}

export function useLatestRun() {
  return useQuery({
    queryKey: ['agent-runs', 'latest'],
    queryFn: async () => (await unwrap(api.GET('/api/v1/agent-runs', { params: { query: { limit: 1 } } }))).items[0] ?? null,
  });
}

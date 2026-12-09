import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api/client';
import { unwrap } from '@/lib/api/request';
import type { TokenCreate } from '@/lib/api/types';
import { collectPages } from '@/lib/pagination';
import { invalidateRoots } from '@/lib/queries';

const MAX_LIMIT = 200;

export function useTokens() {
  return useQuery({
    queryKey: ['tokens', 'all'],
    queryFn: () => collectPages((cursor) => unwrap(api.GET('/api/v1/tokens', { params: { query: { limit: MAX_LIMIT, cursor } } }))),
  });
}

export function useCreateToken() {
  const queryClient = useQueryClient();
  return useMutation({
    gcTime: 0,
    mutationFn: (body: TokenCreate) => unwrap(api.POST('/api/v1/tokens', { body })),
    onSuccess: () => invalidateRoots(queryClient, ['tokens']),
  });
}

export function useRevokeToken() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => unwrap(api.DELETE('/api/v1/tokens/{id}', { params: { path: { id } } })),
    onSuccess: () => invalidateRoots(queryClient, ['tokens']),
  });
}

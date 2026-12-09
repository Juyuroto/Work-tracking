import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api/client';
import { unwrap } from '@/lib/api/request';
import type { CompanyCreate } from '@/lib/api/types';
import { collectPages, flattenPages, nextPageParam } from '@/lib/pagination';
import { ALL_ROOTS, invalidateRoots } from '@/lib/queries';

const PAGE_SIZE = 20;
const MAX_LIMIT = 200;

export function useCompanies(q: string) {
  const query = useInfiniteQuery({
    queryKey: ['companies', 'list', q],
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam }) =>
      unwrap(api.GET('/api/v1/companies', { params: { query: { limit: PAGE_SIZE, cursor: pageParam, q: q || undefined } } })),
    getNextPageParam: nextPageParam,
  });
  return { ...query, companies: flattenPages(query.data?.pages) };
}

export function useAllCompanies() {
  return useQuery({
    queryKey: ['companies', 'all'],
    queryFn: () =>
      collectPages((cursor) => unwrap(api.GET('/api/v1/companies', { params: { query: { limit: MAX_LIMIT, cursor } } }))),
  });
}

export function useCompany(id: number, enabled = true) {
  return useQuery({
    enabled,
    queryKey: ['companies', 'detail', id],
    queryFn: () => unwrap(api.GET('/api/v1/companies/{id}', { params: { path: { id } } })),
  });
}

export function useSaveCompany(id?: number) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: CompanyCreate) =>
      id === undefined
        ? unwrap(api.POST('/api/v1/companies', { body }))
        : unwrap(api.PUT('/api/v1/companies/{id}', { params: { path: { id } }, body })),
    onSuccess: () => invalidateRoots(queryClient, ['companies']),
  });
}

export function useDeleteCompany(id: number) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => unwrap(api.DELETE('/api/v1/companies/{id}', { params: { path: { id } } })),
    onSuccess: () => {
      queryClient.removeQueries({ queryKey: ['companies', 'detail', id] });
      return invalidateRoots(queryClient, ALL_ROOTS);
    },
  });
}

import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api/client';
import { unwrap } from '@/lib/api/request';
import type { ContactCreate } from '@/lib/api/types';
import { collectPages, flattenPages, nextPageParam } from '@/lib/pagination';
import { invalidateRoots } from '@/lib/queries';

const PAGE_SIZE = 20;
const MAX_LIMIT = 200;

export interface ContactFilters {
  q: string;
  companyId: number | undefined;
}

export function useContacts(filters: ContactFilters) {
  const query = useInfiniteQuery({
    queryKey: ['contacts', 'list', filters],
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam }) =>
      unwrap(
        api.GET('/api/v1/contacts', {
          params: { query: { limit: PAGE_SIZE, cursor: pageParam, q: filters.q || undefined, company_id: filters.companyId } },
        }),
      ),
    getNextPageParam: nextPageParam,
  });
  return { ...query, contacts: flattenPages(query.data?.pages) };
}

export function useAllContacts() {
  return useQuery({
    queryKey: ['contacts', 'all'],
    queryFn: () =>
      collectPages((cursor) => unwrap(api.GET('/api/v1/contacts', { params: { query: { limit: MAX_LIMIT, cursor } } }))),
  });
}

export function useContact(id: number, enabled = true) {
  return useQuery({
    enabled,
    queryKey: ['contacts', 'detail', id],
    queryFn: () => unwrap(api.GET('/api/v1/contacts/{id}', { params: { path: { id } } })),
  });
}

export function useSaveContact(id?: number) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: ContactCreate) =>
      id === undefined
        ? unwrap(api.POST('/api/v1/contacts', { body }))
        : unwrap(api.PUT('/api/v1/contacts/{id}', { params: { path: { id } }, body })),
    onSuccess: () => invalidateRoots(queryClient, ['contacts', 'interactions']),
  });
}

export function useDeleteContact(id: number) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => unwrap(api.DELETE('/api/v1/contacts/{id}', { params: { path: { id } } })),
    onSuccess: () => {
      queryClient.removeQueries({ queryKey: ['contacts', 'detail', id] });
      return invalidateRoots(queryClient, ['contacts', 'interactions']);
    },
  });
}

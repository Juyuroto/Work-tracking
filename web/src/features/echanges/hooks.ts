import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api/client';
import { unwrap } from '@/lib/api/request';
import type { InteractionCreate } from '@/lib/api/types';
import { collectPages } from '@/lib/pagination';
import { invalidateRoots } from '@/lib/queries';

const MAX_LIMIT = 200;

export interface InteractionScope {
  applicationId?: number;
  contactId?: number;
}

export function useInteractions(scope: InteractionScope) {
  return useQuery({
    queryKey: ['interactions', 'list', scope],
    queryFn: () =>
      collectPages((cursor) =>
        unwrap(
          api.GET('/api/v1/interactions', {
            params: { query: { limit: MAX_LIMIT, cursor, application_id: scope.applicationId, contact_id: scope.contactId } },
          }),
        ),
      ),
  });
}

export function useSaveInteraction(id?: number) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: InteractionCreate) =>
      id === undefined
        ? unwrap(api.POST('/api/v1/interactions', { body }))
        : unwrap(api.PUT('/api/v1/interactions/{id}', { params: { path: { id } }, body })),
    onSuccess: () => invalidateRoots(queryClient, ['interactions']),
  });
}

export function useDeleteInteraction() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => unwrap(api.DELETE('/api/v1/interactions/{id}', { params: { path: { id } } })),
    onSuccess: () => invalidateRoots(queryClient, ['interactions']),
  });
}

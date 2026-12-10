import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api/client';
import { unwrap } from '@/lib/api/request';
import type { Application, ApplicationCreate, ApplicationStatus } from '@/lib/api/types';
import { collectPages } from '@/lib/pagination';
import { invalidateRoots } from '@/lib/queries';
import { applyStatus, revertStatus } from './kanban';

const MAX_LIMIT = 200;
const ALL_KEY = ['applications', 'all'];
const DETAIL_KEY = ['applications', 'detail'];

export function useAllApplications() {
  return useQuery({
    queryKey: ALL_KEY,
    queryFn: () =>
      collectPages((cursor) => unwrap(api.GET('/api/v1/applications', { params: { query: { limit: MAX_LIMIT, cursor } } }))),
  });
}

export function useApplication(id: number, enabled = true) {
  return useQuery({
    enabled,
    queryKey: [...DETAIL_KEY, id],
    queryFn: () => unwrap(api.GET('/api/v1/applications/{id}', { params: { path: { id } } })),
  });
}

export function useLinkedOffer(offerId: number | undefined) {
  return useQuery({
    queryKey: ['offers', 'detail', offerId],
    enabled: offerId !== undefined,
    queryFn: () => unwrap(api.GET('/api/v1/offers/{id}', { params: { path: { id: offerId ?? 0 } } })),
  });
}

export function useSaveApplication(id?: number) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: ApplicationCreate) =>
      id === undefined
        ? unwrap(api.POST('/api/v1/applications', { body }))
        : unwrap(api.PUT('/api/v1/applications/{id}', { params: { path: { id } }, body })),
    onSuccess: () => invalidateRoots(queryClient, ['applications', 'dashboard']),
  });
}

export function useDeleteApplication(id: number) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => unwrap(api.DELETE('/api/v1/applications/{id}', { params: { path: { id } } })),
    onSuccess: () => {
      queryClient.removeQueries({ queryKey: [...DETAIL_KEY, id] });
      return invalidateRoots(queryClient, ['applications', 'interactions', 'dashboard']);
    },
  });
}

export interface MoveVariables {
  id: number;
  title: string;
  status: ApplicationStatus;
  previous: ApplicationStatus;
}

interface MoveCallbacks {
  onMoved: (variables: MoveVariables) => void;
  onFailed: (variables: MoveVariables) => void;
}

const MOVE_KEY = ['applications', 'move'];

export function useMoveApplication({ onMoved, onFailed }: MoveCallbacks) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationKey: MOVE_KEY,
    mutationFn: ({ id, status }: MoveVariables) =>
      unwrap(api.PATCH('/api/v1/applications/{id}/status', { params: { path: { id } }, body: { status } })),
    onMutate: async ({ id, status }) => {
      await queryClient.cancelQueries({ queryKey: ALL_KEY });
      queryClient.setQueryData<Application[]>(ALL_KEY, (data) => data && applyStatus(data, id, status));
      queryClient.setQueryData<Application>([...DETAIL_KEY, id], (data) => data && { ...data, status });
    },
    onSuccess: (_data, variables) => onMoved(variables),
    onError: (_error, variables) => {
      const { id, status, previous } = variables;
      queryClient.setQueryData<Application[]>(ALL_KEY, (data) => data && revertStatus(data, id, status, previous));
      queryClient.setQueryData<Application>([...DETAIL_KEY, id], (data) =>
        data && data.status === status ? { ...data, status: previous } : data,
      );
      onFailed(variables);
    },
    onSettled: () => {
      if (queryClient.isMutating({ mutationKey: MOVE_KEY }) <= 1) {
        return invalidateRoots(queryClient, ['applications', 'dashboard']);
      }
    },
  });
}

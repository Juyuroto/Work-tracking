import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api/client';
import { unwrap } from '@/lib/api/request';
import type { components } from '@/lib/api/schema';
import { invalidateRoots } from '@/lib/queries';

export type Source = components['schemas']['Source'];
export type SourceCreate = components['schemas']['SourceCreate'];
export type SourceUpdate = components['schemas']['SourceUpdate'];

const ROOTS = ['sources'];

export function useSources() {
  return useQuery({
    queryKey: ['sources', 'all'],
    queryFn: async () => (await unwrap(api.GET('/api/v1/sources'))).items,
  });
}

export function useCreateSource() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: SourceCreate) => unwrap(api.POST('/api/v1/sources', { body })),
    onSuccess: () => invalidateRoots(queryClient, ROOTS),
  });
}

export function useUpdateSource(id: number) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: SourceUpdate) => unwrap(api.PATCH('/api/v1/sources/{id}', { params: { path: { id } }, body })),
    onSuccess: () => invalidateRoots(queryClient, ROOTS),
  });
}

export function useSwapSources() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (moves: { id: number; position: number }[]) =>
      Promise.all(moves.map(({ id, position }) => unwrap(api.PATCH('/api/v1/sources/{id}', { params: { path: { id } }, body: { position } })))),
    onSettled: () => invalidateRoots(queryClient, ROOTS),
  });
}

export function useDeleteSource() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => unwrap(api.DELETE('/api/v1/sources/{id}', { params: { path: { id } } })),
    onSuccess: () => invalidateRoots(queryClient, ROOTS),
  });
}

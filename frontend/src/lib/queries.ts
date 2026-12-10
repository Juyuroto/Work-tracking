import type { QueryClient } from '@tanstack/react-query';

export function invalidateRoots(queryClient: QueryClient, roots: string[]): Promise<unknown> {
  return Promise.all(roots.map((root) => queryClient.invalidateQueries({ queryKey: [root] })));
}

export const ALL_ROOTS = ['applications', 'companies', 'contacts', 'interactions', 'dashboard'];

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api/client';
import { unwrap } from '@/lib/api/request';
import type { Profile } from '@/lib/api/types';

const PROFILE_KEY = ['profile'];

export function useProfile() {
  return useQuery({ queryKey: PROFILE_KEY, queryFn: () => unwrap(api.GET('/api/v1/profile')) });
}

export function useSaveProfile() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (profile: Profile) => unwrap(api.PUT('/api/v1/profile', { body: profile })),
    onSuccess: (saved) => queryClient.setQueryData(PROFILE_KEY, saved),
  });
}

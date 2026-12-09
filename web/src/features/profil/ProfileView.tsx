'use client';

import PageHeader from '@/components/layout/PageHeader';
import QueryState from '@/components/ui/QueryState';
import { useProfile } from './hooks';
import ProfileForm from './ProfileForm';

export default function ProfileView() {
  const { data, isPending, error, refetch } = useProfile();
  return (
    <>
      <PageHeader title="Profil" description="Critères utilisés par l’agent pour chercher et noter les offres." />
      <QueryState isPending={isPending} error={error} onRetry={() => void refetch()}>
        {data && <ProfileForm profile={data} />}
      </QueryState>
    </>
  );
}

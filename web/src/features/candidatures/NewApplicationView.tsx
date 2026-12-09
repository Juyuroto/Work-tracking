'use client';

import { useRouter } from 'next/navigation';
import PageHeader from '@/components/layout/PageHeader';
import ApplicationForm from './ApplicationForm';

export default function NewApplicationView({ defaultCompanyId }: { defaultCompanyId?: string }) {
  const router = useRouter();
  return (
    <>
      <PageHeader title="Nouvelle candidature" icon="PenLine" />
      <ApplicationForm
        defaultCompanyId={defaultCompanyId}
        cancelHref="/candidatures"
        onSaved={(application) => router.push(`/candidatures/${application.id}`)}
      />
    </>
  );
}

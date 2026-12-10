'use client';

import { useRouter } from 'next/navigation';
import PageHeader from '@/components/layout/PageHeader';
import CompanyForm from './CompanyForm';

export default function NewCompanyView() {
  const router = useRouter();
  return (
    <>
      <PageHeader title="Nouvelle entreprise" icon="Building2" />
      <CompanyForm cancelHref="/entreprises" onSaved={(company) => router.push(`/entreprises/${company.id}`)} />
    </>
  );
}

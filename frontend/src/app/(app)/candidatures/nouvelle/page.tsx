import type { Metadata } from 'next';
import NewApplicationView from '@/features/candidatures/NewApplicationView';

export const metadata: Metadata = { title: 'Nouvelle candidature' };

export default async function NewApplicationPage({ searchParams }: { searchParams: Promise<{ company_id?: string }> }) {
  const { company_id: companyId } = await searchParams;
  return <NewApplicationView defaultCompanyId={companyId} />;
}

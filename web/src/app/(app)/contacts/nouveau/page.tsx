import type { Metadata } from 'next';
import NewContactView from '@/features/contacts/NewContactView';

export const metadata: Metadata = { title: 'Nouveau contact' };

export default async function NewContactPage({ searchParams }: { searchParams: Promise<{ company_id?: string }> }) {
  const { company_id: companyId } = await searchParams;
  return <NewContactView defaultCompanyId={companyId} />;
}

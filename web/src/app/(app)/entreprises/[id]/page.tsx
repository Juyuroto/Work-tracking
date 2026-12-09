import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import CompanyDetail from '@/features/entreprises/CompanyDetail';
import { optionalId } from '@/lib/form';

export const metadata: Metadata = { title: 'Entreprise' };

export default async function CompanyPage({ params }: { params: Promise<{ id: string }> }) {
  const id = optionalId((await params).id);
  if (id === undefined) notFound();
  return <CompanyDetail id={id} />;
}

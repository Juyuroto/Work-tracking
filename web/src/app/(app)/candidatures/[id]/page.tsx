import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import ApplicationDetail from '@/features/candidatures/ApplicationDetail';
import { optionalId } from '@/lib/form';

export const metadata: Metadata = { title: 'Candidature' };

export default async function ApplicationPage({ params }: { params: Promise<{ id: string }> }) {
  const id = optionalId((await params).id);
  if (id === undefined) notFound();
  return <ApplicationDetail id={id} />;
}

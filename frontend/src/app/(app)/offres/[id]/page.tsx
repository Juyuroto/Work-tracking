import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import OfferDetail from '@/features/offres/OfferDetail';
import { optionalId } from '@/lib/form';

export const metadata: Metadata = { title: 'Offre' };

export default async function OfferPage({ params }: { params: Promise<{ id: string }> }) {
  const id = optionalId((await params).id);
  if (id === undefined) notFound();
  return <OfferDetail id={id} />;
}

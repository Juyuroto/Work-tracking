import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import ContactDetail from '@/features/contacts/ContactDetail';
import { optionalId } from '@/lib/form';

export const metadata: Metadata = { title: 'Contact' };

export default async function ContactPage({ params }: { params: Promise<{ id: string }> }) {
  const id = optionalId((await params).id);
  if (id === undefined) notFound();
  return <ContactDetail id={id} />;
}

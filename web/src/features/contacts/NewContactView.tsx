'use client';

import { useRouter } from 'next/navigation';
import PageHeader from '@/components/layout/PageHeader';
import ContactForm from './ContactForm';

export default function NewContactView({ defaultCompanyId }: { defaultCompanyId?: string }) {
  const router = useRouter();
  return (
    <>
      <PageHeader title="Nouveau contact" icon="Users" />
      <ContactForm defaultCompanyId={defaultCompanyId} cancelHref="/contacts" onSaved={(contact) => router.push(`/contacts/${contact.id}`)} />
    </>
  );
}

'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import PageHeader from '@/components/layout/PageHeader';
import ConfirmDelete from '@/components/ui/ConfirmDelete';
import NotFoundNotice from '@/components/ui/NotFoundNotice';
import QueryState from '@/components/ui/QueryState';
import Section from '@/components/ui/Section';
import InteractionsSection from '@/features/echanges/InteractionsSection';
import { useCompany } from '@/features/entreprises/hooks';
import { safeHttpUrl } from '@/lib/url';
import ContactForm from './ContactForm';
import { useContact, useDeleteContact } from './hooks';

export default function ContactDetail({ id }: { id: number }) {
  const router = useRouter();
  const remove = useDeleteContact(id);
  const contact = useContact(id, !remove.isSuccess);
  const data = contact.data;
  const company = useCompany(data?.company_id ?? 0, data?.company_id !== undefined);
  const linkedin = data?.linkedin ? safeHttpUrl(data.linkedin) : undefined;

  return (
    <QueryState
      isPending={contact.isPending}
      error={contact.error}
      onRetry={() => void contact.refetch()}
      notFound={<NotFoundNotice what="Contact" backHref="/contacts" backLabel="Retour aux contacts" />}
    >
      {data && (
        <>
          <PageHeader title={data.name} description={data.role}>
            {linkedin && (
              <a href={linkedin} target="_blank" rel="noopener noreferrer">
                LinkedIn<span className="sr-only"> (nouvel onglet)</span>
              </a>
            )}
          </PageHeader>
          {data.company_id !== undefined && company.data && (
            <p>
              Entreprise : <Link href={`/entreprises/${data.company_id}`}>{company.data.name}</Link>
            </p>
          )}
          <InteractionsSection scope={{ contactId: id }} />
          <Section title="Modifier le contact">
            <ContactForm contact={data} />
          </Section>
          <Section title="Suppression">
            <ConfirmDelete
              label="Supprimer le contact"
              warning="Supprimer ce contact ? Ses échanges sont conservés, sans contact associé."
              isPending={remove.isPending}
              error={remove.error}
              onConfirm={() => remove.mutate(undefined, { onSuccess: () => router.replace('/contacts') })}
            />
          </Section>
        </>
      )}
    </QueryState>
  );
}

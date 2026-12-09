'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import PageHeader from '@/components/layout/PageHeader';
import ConfirmDelete from '@/components/ui/ConfirmDelete';
import EntityList from '@/components/ui/EntityList';
import NotFoundNotice from '@/components/ui/NotFoundNotice';
import QueryState from '@/components/ui/QueryState';
import Section from '@/components/ui/Section';
import { formatDay } from '@/lib/format';
import { APPLICATION_KIND_LABELS } from '@/lib/labels';
import { safeHttpUrl } from '@/lib/url';
import { useAllApplications } from '@/features/candidatures/hooks';
import StatusBadge from '@/features/candidatures/StatusBadge';
import { useAllContacts } from '@/features/contacts/hooks';
import CompanyForm from './CompanyForm';
import { useCompany, useDeleteCompany } from './hooks';
import '@/assets/css/DetailLayout.css';

export default function CompanyDetail({ id }: { id: number }) {
  const router = useRouter();
  const remove = useDeleteCompany(id);
  const company = useCompany(id, !remove.isSuccess);
  const applications = useAllApplications();
  const contacts = useAllContacts();
  const data = company.data;
  const website = data?.website ? safeHttpUrl(data.website) : undefined;
  const companyApplications = (applications.data ?? []).filter((item) => item.company_id === id);
  const companyContacts = (contacts.data ?? []).filter((item) => item.company_id === id);

  return (
    <QueryState
      isPending={company.isPending}
      error={company.error}
      onRetry={() => void company.refetch()}
      notFound={<NotFoundNotice what="Entreprise" backHref="/entreprises" backLabel="Retour aux entreprises" />}
    >
      {data && (
        <>
          <PageHeader title={data.name} description={[data.sector, data.city, data.size].filter(Boolean).join(' · ')}>
            {website && (
              <a href={website} target="_blank" rel="noopener noreferrer">
                Site web<span className="sr-only"> (nouvel onglet)</span>
              </a>
            )}
          </PageHeader>
          <div className="detail-layout__split">
            <Section title="Candidatures" action={<Link href={`/candidatures/nouvelle?company_id=${id}`} aria-label="Ajouter une candidature">Ajouter</Link>}>
              {companyApplications.length === 0 ? (
                <p>Aucune candidature chez cette entreprise.</p>
              ) : (
                <EntityList
                  items={companyApplications.map((item) => ({
                    key: item.id,
                    href: `/candidatures/${item.id}`,
                    title: item.title,
                    meta: [APPLICATION_KIND_LABELS[item.kind], item.applied_on && `Envoyée le ${formatDay(item.applied_on)}`].filter(Boolean).join(' · '),
                    badge: <StatusBadge status={item.status} />,
                  }))}
                />
              )}
            </Section>
            <Section title="Contacts" action={<Link href={`/contacts/nouveau?company_id=${id}`} aria-label="Ajouter un contact">Ajouter</Link>}>
              {companyContacts.length === 0 ? (
                <p>Aucun contact dans cette entreprise.</p>
              ) : (
                <EntityList
                  items={companyContacts.map((item) => ({
                    key: item.id,
                    href: `/contacts/${item.id}`,
                    title: item.name,
                    meta: [item.role, item.email].filter(Boolean).join(' · '),
                  }))}
                />
              )}
            </Section>
          </div>
          <Section title="Modifier l’entreprise">
            <CompanyForm company={data} />
          </Section>
          <Section title="Suppression">
            <ConfirmDelete
              label="Supprimer l’entreprise"
              warning="Supprimer cette entreprise supprime aussi ses candidatures et leurs échanges. Ses contacts sont conservés sans entreprise."
              isPending={remove.isPending}
              error={remove.error}
              onConfirm={() => remove.mutate(undefined, { onSuccess: () => router.replace('/entreprises') })}
            />
          </Section>
        </>
      )}
    </QueryState>
  );
}

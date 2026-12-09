'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import PageHeader from '@/components/layout/PageHeader';
import ConfirmDelete from '@/components/ui/ConfirmDelete';
import NotFoundNotice from '@/components/ui/NotFoundNotice';
import Notice from '@/components/ui/Notice';
import QueryState from '@/components/ui/QueryState';
import Section from '@/components/ui/Section';
import InteractionsSection from '@/features/echanges/InteractionsSection';
import { useCompany } from '@/features/entreprises/hooks';
import { formatDay, todayInParis } from '@/lib/format';
import { safeHttpUrl } from '@/lib/url';
import ApplicationForm from './ApplicationForm';
import { useApplication, useDeleteApplication, useLinkedOffer } from './hooks';
import { isDue } from './kanban';
import StatusBadge from './StatusBadge';

export default function ApplicationDetail({ id }: { id: number }) {
  const router = useRouter();
  const remove = useDeleteApplication(id);
  const application = useApplication(id, !remove.isSuccess);
  const data = application.data;
  const company = useCompany(data?.company_id ?? 0, data !== undefined);
  const offer = useLinkedOffer(data?.offer_id);
  const url = data?.url ? safeHttpUrl(data.url) : undefined;
  const offerUrl = offer.data ? safeHttpUrl(offer.data.url) : undefined;

  return (
    <QueryState
      isPending={application.isPending}
      error={application.error}
      onRetry={() => void application.refetch()}
      notFound={<NotFoundNotice what="Candidature" backHref="/candidatures" backLabel="Retour aux candidatures" />}
    >
      {data && (
        <>
          <PageHeader title={data.title}>
            {url && (
              <a href={url} target="_blank" rel="noopener noreferrer">
                Voir l’offre<span className="sr-only"> (nouvel onglet)</span>
              </a>
            )}
          </PageHeader>
          <p>
            {company.data && (
              <>
                <Link href={`/entreprises/${data.company_id}`}>{company.data.name}</Link>{' '}
              </>
            )}
            <StatusBadge status={data.status} />
          </p>
          {offer.data && (
            <p>
              Offre d’origine :{' '}
              {offerUrl ? (
                <a href={offerUrl} target="_blank" rel="noopener noreferrer">
                  {offer.data.title}
                  <span className="sr-only"> (nouvel onglet)</span>
                </a>
              ) : (
                offer.data.title
              )}
              {offer.data.score !== undefined && ` (score ${offer.data.score}/100)`}
            </p>
          )}
          {isDue(data.next_action_on, todayInParis()) && (
            <Notice tone="info">
              Action à faire : {[data.next_action, data.next_action_on && formatDay(data.next_action_on)].filter(Boolean).join(' · ')}
            </Notice>
          )}
          <InteractionsSection scope={{ applicationId: id }} />
          <Section title="Modifier la candidature">
            <ApplicationForm application={data} />
          </Section>
          <Section title="Suppression">
            <ConfirmDelete
              label="Supprimer la candidature"
              warning="Supprimer cette candidature supprime aussi ses échanges."
              isPending={remove.isPending}
              error={remove.error}
              onConfirm={() => remove.mutate(undefined, { onSuccess: () => router.replace('/candidatures') })}
            />
          </Section>
        </>
      )}
    </QueryState>
  );
}

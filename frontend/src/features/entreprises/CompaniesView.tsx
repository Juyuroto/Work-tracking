'use client';

import { useState } from 'react';
import PageHeader from '@/components/layout/PageHeader';
import ButtonLink from '@/components/ui/ButtonLink';
import EmptyState from '@/components/ui/EmptyState';
import LiveRegion from '@/components/ui/LiveRegion';
import LoadMore from '@/components/ui/LoadMore';
import QueryState from '@/components/ui/QueryState';
import SearchForm from '@/components/ui/SearchForm';
import { useAllApplications } from '@/features/candidatures/hooks';
import { useAllContacts } from '@/features/contacts/hooks';
import CompanyCard from './CompanyCard';
import { useCompanies } from './hooks';

function countBy(items: { company_id?: number }[] | undefined) {
  if (!items) return undefined;
  const counts = new Map<number, number>();
  for (const { company_id } of items) if (company_id !== undefined) counts.set(company_id, (counts.get(company_id) ?? 0) + 1);
  return counts;
}

export default function CompaniesView() {
  const [q, setQ] = useState('');
  const { companies, isPending, error, isFetchNextPageError, isFetchingNextPage, hasNextPage, fetchNextPage, refetch } = useCompanies(q);
  const applicationCounts = countBy(useAllApplications().data);
  const contactCounts = countBy(useAllContacts().data);

  return (
    <>
      <PageHeader title="Entreprises" icon="Building2">
        <ButtonLink href="/entreprises/nouvelle" variant="primary" icon="Plus">
          Nouvelle entreprise
        </ButtonLink>
      </PageHeader>
      <SearchForm label="Rechercher une entreprise" defaultValue={q} onSearch={setQ} />
      <LiveRegion>{!isPending && !error && companies.length === 0 ? 'Aucune entreprise ne correspond.' : null}</LiveRegion>
      <QueryState isPending={isPending} error={isFetchNextPageError ? null : error} onRetry={() => void refetch()}>
        {companies.length === 0 ? (
          <EmptyState
            icon={q ? 'SearchX' : 'Building2'}
            title={q ? 'Aucun résultat' : 'Aucune entreprise'}
            description={q ? undefined : 'Ajoutez la première pour suivre vos candidatures.'}
          >
            {!q && (
              <ButtonLink href="/entreprises/nouvelle" variant="primary" icon="Plus">
                Nouvelle entreprise
              </ButtonLink>
            )}
          </EmptyState>
        ) : (
          <ul className="grid-cards company-list">
            {companies.map((company) => (
              <CompanyCard key={company.id} company={company} applications={applicationCounts?.get(company.id) ?? (applicationCounts ? 0 : undefined)} contacts={contactCounts?.get(company.id) ?? (contactCounts ? 0 : undefined)} />
            ))}
          </ul>
        )}
        <LoadMore hasNextPage={hasNextPage} isFetching={isFetchingNextPage} error={isFetchNextPageError ? error : null} onLoadMore={() => void fetchNextPage()} />
      </QueryState>
    </>
  );
}

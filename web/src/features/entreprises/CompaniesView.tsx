'use client';

import Link from 'next/link';
import { useState } from 'react';
import PageHeader from '@/components/layout/PageHeader';
import EntityList from '@/components/ui/EntityList';
import LiveRegion from '@/components/ui/LiveRegion';
import LoadMore from '@/components/ui/LoadMore';
import QueryState from '@/components/ui/QueryState';
import SearchForm from '@/components/ui/SearchForm';
import { useCompanies } from './hooks';

export default function CompaniesView() {
  const [q, setQ] = useState('');
  const { companies, isPending, error, isFetchNextPageError, isFetchingNextPage, hasNextPage, fetchNextPage, refetch } = useCompanies(q);

  return (
    <>
      <PageHeader title="Entreprises">
        <Link href="/entreprises/nouvelle">Nouvelle entreprise</Link>
      </PageHeader>
      <SearchForm label="Rechercher une entreprise" defaultValue={q} onSearch={setQ} />
      <LiveRegion>{!isPending && !error && companies.length === 0 ? 'Aucune entreprise ne correspond.' : null}</LiveRegion>
      <QueryState isPending={isPending} error={isFetchNextPageError ? null : error} onRetry={() => void refetch()}>
        <EntityList
          items={companies.map((company) => ({
            key: company.id,
            href: `/entreprises/${company.id}`,
            title: company.name,
            meta: [company.sector, company.city, company.size].filter(Boolean).join(' · '),
          }))}
        />
        <LoadMore hasNextPage={hasNextPage} isFetching={isFetchingNextPage} error={isFetchNextPageError ? error : null} onLoadMore={() => void fetchNextPage()} />
      </QueryState>
    </>
  );
}

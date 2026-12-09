'use client';

import Link from 'next/link';
import { useState } from 'react';
import PageHeader from '@/components/layout/PageHeader';
import EntityList from '@/components/ui/EntityList';
import LiveRegion from '@/components/ui/LiveRegion';
import LoadMore from '@/components/ui/LoadMore';
import QueryState from '@/components/ui/QueryState';
import SearchForm from '@/components/ui/SearchForm';
import Field from '@/components/ui/Field';
import { useAllCompanies } from '@/features/entreprises/hooks';
import { optionalId } from '@/lib/form';
import { useContacts } from './hooks';
import type { ContactFilters } from './hooks';

export default function ContactsView() {
  const [filters, setFilters] = useState<ContactFilters>({ q: '', companyId: undefined });
  const companies = useAllCompanies();
  const { contacts, isPending, error, isFetchNextPageError, isFetchingNextPage, hasNextPage, fetchNextPage, refetch } = useContacts(filters);
  const companyNames = new Map((companies.data ?? []).map((item) => [item.id, item.name]));

  return (
    <>
      <PageHeader title="Contacts">
        <Link href="/contacts/nouveau">Nouveau contact</Link>
      </PageHeader>
      <SearchForm
        label="Rechercher un contact"
        defaultValue={filters.q}
        onSearch={(q) => setFilters((current) => ({ ...current, q }))}
      >
        <Field label="Entreprise">
          {(props) => (
            <select
              {...props}
              className="control"
              value={filters.companyId === undefined ? '' : String(filters.companyId)}
              onChange={(event) => setFilters((current) => ({ ...current, companyId: optionalId(event.target.value) }))}
            >
              <option value="">Toutes</option>
              {(companies.data ?? []).map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </select>
          )}
        </Field>
      </SearchForm>
      <LiveRegion>{!isPending && !error && contacts.length === 0 ? 'Aucun contact ne correspond.' : null}</LiveRegion>
      <QueryState isPending={isPending} error={isFetchNextPageError ? null : error} onRetry={() => void refetch()}>
        <EntityList
          items={contacts.map((contact) => ({
            key: contact.id,
            href: `/contacts/${contact.id}`,
            title: contact.name,
            meta: [contact.role, contact.company_id === undefined ? undefined : companyNames.get(contact.company_id), contact.email].filter(Boolean).join(' · '),
          }))}
        />
        <LoadMore hasNextPage={hasNextPage} isFetching={isFetchingNextPage} error={isFetchNextPageError ? error : null} onLoadMore={() => void fetchNextPage()} />
      </QueryState>
    </>
  );
}

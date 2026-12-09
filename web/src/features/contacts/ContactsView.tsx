'use client';

import { useState } from 'react';
import PageHeader from '@/components/layout/PageHeader';
import ButtonLink from '@/components/ui/ButtonLink';
import EmptyState from '@/components/ui/EmptyState';
import EntityList from '@/components/ui/EntityList';
import Field from '@/components/ui/Field';
import LiveRegion from '@/components/ui/LiveRegion';
import LoadMore from '@/components/ui/LoadMore';
import QueryState from '@/components/ui/QueryState';
import SearchForm from '@/components/ui/SearchForm';
import { useAllCompanies } from '@/features/entreprises/hooks';
import { optionalId } from '@/lib/form';
import ContactActions from './ContactActions';
import { useContacts } from './hooks';
import type { ContactFilters } from './hooks';
import '@/assets/css/ContactsView.css';

export default function ContactsView() {
  const [filters, setFilters] = useState<ContactFilters>({ q: '', companyId: undefined });
  const companies = useAllCompanies();
  const { contacts, isPending, error, isFetchNextPageError, isFetchingNextPage, hasNextPage, fetchNextPage, refetch } = useContacts(filters);
  const companyNames = new Map((companies.data ?? []).map((item) => [item.id, item.name]));
  const isFiltered = filters.q !== '' || filters.companyId !== undefined;

  return (
    <>
      <PageHeader title="Contacts" icon="Users">
        <ButtonLink href="/contacts/nouveau" variant="primary" icon="Plus">
          Nouveau contact
        </ButtonLink>
      </PageHeader>
      <SearchForm
        label="Rechercher un contact"
        defaultValue={filters.q}
        onSearch={(q) => setFilters((current) => ({ ...current, q }))}
      >
        <Field label="Entreprise" icon="Building2">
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
        {contacts.length === 0 ? (
          <EmptyState
            icon={isFiltered ? 'SearchX' : 'Users'}
            title={isFiltered ? 'Aucun contact trouvé' : 'Aucun contact'}
            description={isFiltered ? 'Essayez une autre recherche.' : 'Ajoutez les personnes rencontrées.'}
          >
            {!isFiltered && (
              <ButtonLink href="/contacts/nouveau" variant="primary" icon="Plus">
                Nouveau contact
              </ButtonLink>
            )}
          </EmptyState>
        ) : (
          <div className="contact-list">
          <EntityList
            items={contacts.map((contact) => {
              const companyName = contact.company_id === undefined ? undefined : companyNames.get(contact.company_id);
              return {
                key: contact.id,
                href: `/contacts/${contact.id}`,
                title: contact.name,
                meta: contact.role ?? '',
                avatar: contact.name,
                details: companyName ? [{ icon: 'Building2' as const, text: companyName }] : [],
                badge: <ContactActions contact={contact} />,
              };
            })}
          />
          </div>
        )}
        <LoadMore hasNextPage={hasNextPage} isFetching={isFetchingNextPage} error={isFetchNextPageError ? error : null} onLoadMore={() => void fetchNextPage()} />
      </QueryState>
    </>
  );
}

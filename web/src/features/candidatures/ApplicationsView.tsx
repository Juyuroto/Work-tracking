'use client';

import Link from 'next/link';
import { useState } from 'react';
import PageHeader from '@/components/layout/PageHeader';
import Field from '@/components/ui/Field';
import QueryState from '@/components/ui/QueryState';
import { useAllCompanies } from '@/features/entreprises/hooks';
import type { ApplicationStatus } from '@/lib/api/types';
import { APPLICATION_STATUS_LABELS, APPLICATION_STATUSES } from '@/lib/labels';
import { useAllApplications } from './hooks';
import KanbanBoard from './KanbanBoard';
import '@/assets/css/ApplicationsView.css';

export default function ApplicationsView() {
  const applications = useAllApplications();
  const companies = useAllCompanies();
  const [statusFilter, setStatusFilter] = useState<ApplicationStatus | ''>('');
  const companyNames = new Map((companies.data ?? []).map((item) => [item.id, item.name]));
  const data = applications.data ?? [];

  return (
    <>
      <PageHeader title="Candidatures">
        <Link href="/candidatures/nouvelle">Nouvelle candidature</Link>
      </PageHeader>
      <div className="applications-view__filter">
        <Field label="Afficher">
          {(props) => (
            <select
              {...props}
              className="control"
              value={statusFilter}
              onChange={(event) => setStatusFilter(APPLICATION_STATUSES.find((item) => item === event.target.value) ?? '')}
            >
              <option value="">Tous les statuts</option>
              {APPLICATION_STATUSES.map((status) => (
                <option key={status} value={status}>
                  {APPLICATION_STATUS_LABELS[status]}
                </option>
              ))}
            </select>
          )}
        </Field>
      </div>
      <QueryState isPending={applications.isPending} error={applications.error} onRetry={() => void applications.refetch()}>
        {data.length === 0 ? (
          <p>
            Aucune candidature pour l’instant. <Link href="/candidatures/nouvelle">Ajouter la première</Link>.
          </p>
        ) : (
          <KanbanBoard applications={data} companyNames={companyNames} statusFilter={statusFilter} />
        )}
      </QueryState>
    </>
  );
}

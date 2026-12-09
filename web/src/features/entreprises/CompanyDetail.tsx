'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { buttonClasses } from '@/components/ui/Button';
import ButtonLink from '@/components/ui/ButtonLink';
import CompanyAvatar from '@/components/ui/CompanyAvatar';
import ConfirmDelete from '@/components/ui/ConfirmDelete';
import Icon from '@/components/ui/Icon';
import NotFoundNotice from '@/components/ui/NotFoundNotice';
import QueryState from '@/components/ui/QueryState';
import Section from '@/components/ui/Section';
import StatTile from '@/components/ui/StatTile';
import StatusBadge from '@/components/ui/StatusBadge';
import { formatDay } from '@/lib/format';
import { APPLICATION_KIND_LABELS, APPLICATION_STATUS_LABELS, APPLICATION_STATUSES } from '@/lib/labels';
import { safeHttpUrl } from '@/lib/url';
import { APPLICATION_KIND_ICONS, APPLICATION_STATUS_ICONS } from '@/lib/visual';
import { useAllApplications } from '@/features/candidatures/hooks';
import { useAllContacts } from '@/features/contacts/hooks';
import CompanyForm from './CompanyForm';
import { useCompany, useDeleteCompany } from './hooks';
import '@/assets/css/CompanyDetail.css';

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
  const statusCounts = APPLICATION_STATUSES.map((status) => ({
    status,
    count: companyApplications.filter((item) => item.status === status).length,
  })).filter(({ count }) => count > 0);
  const infos = data
    ? [
        { icon: 'MapPin', label: 'Ville', value: data.city },
        { icon: 'Briefcase', label: 'Secteur', value: data.sector },
        { icon: 'Users', label: 'Taille', value: data.size },
      ] as const
    : [];

  return (
    <QueryState
      isPending={company.isPending}
      error={company.error}
      onRetry={() => void company.refetch()}
      notFound={<NotFoundNotice what="Entreprise" backHref="/entreprises" backLabel="Retour aux entreprises" />}
    >
      {data && (
        <>
          <header className="company-detail__head">
            <CompanyAvatar name={data.name} size="lg" />
            <div className="company-detail__identity">
              <h1 className="company-detail__name">{data.name}</h1>
              <ul className="meta-list">
                {infos.map(({ icon, value }) =>
                  value ? (
                    <li key={icon} className="meta">
                      <Icon name={icon} size="sm" />
                      {value}
                    </li>
                  ) : null,
                )}
              </ul>
            </div>
            <div className="company-detail__actions">
              <ButtonLink href="#modifier" variant="secondary" icon="Pencil">
                Modifier
              </ButtonLink>
              <ButtonLink href="#suppression" variant="danger" icon="Trash2">
                Supprimer
              </ButtonLink>
            </div>
          </header>

          <div className="grid-tiles company-detail__tiles">
            <StatTile label="Candidatures" value={companyApplications.length} icon="Briefcase" href="#candidatures" isLoading={applications.isPending} />
            {statusCounts.map(({ status, count }) => (
              <StatTile key={status} label={APPLICATION_STATUS_LABELS[status]} value={count} icon={APPLICATION_STATUS_ICONS[status]} tone={status} />
            ))}
            <StatTile label="Contacts" value={companyContacts.length} icon="Users" tone="info" href="#contacts" isLoading={contacts.isPending} />
          </div>

          <div className="grid-cards company-detail__blocks">
            <div className="card">
              <Section title="Infos" icon="Building2">
                <ul className="company-detail__infos">
                  {website && (
                    <li className="company-detail__info">
                      <Icon name="Globe" />
                      <a href={website} target="_blank" rel="noopener noreferrer" className="company-detail__site">
                        {website.replace(/^https?:\/\//, '')}
                        <Icon name="ExternalLink" size="sm" />
                        <span className="sr-only"> (nouvel onglet)</span>
                      </a>
                    </li>
                  )}
                  {infos.map(({ icon, label, value }) =>
                    value ? (
                      <li key={icon} className="company-detail__info">
                        <Icon name={icon} />
                        <span className="sr-only">{label} : </span>
                        {value}
                      </li>
                    ) : null,
                  )}
                  {data.notes && (
                    <li className="company-detail__info company-detail__notes measure">
                      <Icon name="FileText" />
                      <span className="sr-only">Notes : </span>
                      {data.notes}
                    </li>
                  )}
                </ul>
                {!website && !data.notes && infos.every(({ value }) => !value) && (
                  <p className="text-muted">
                    <Link href="#modifier">Compléter la fiche</Link>
                  </p>
                )}
              </Section>
            </div>

            <div className="card" id="candidatures">
              <Section
                title="Candidatures"
                icon="Briefcase"
                action={
                  <Link className={buttonClasses({ variant: 'ghost' })} href={`/candidatures/nouvelle?company_id=${id}`} aria-label="Ajouter une candidature">
                    <span className="button__label">
                      <Icon name="Plus" />
                      Ajouter
                    </span>
                  </Link>
                }
              >
                {companyApplications.length === 0 ? (
                  <p className="company-detail__empty">
                    <Icon name="Briefcase" />
                    Aucune candidature
                  </p>
                ) : (
                  <ul className="company-detail__list">
                    {companyApplications.map((item) => (
                      <li key={item.id} className="card card--sunken card--interactive">
                        <h3 className="company-detail__mini-title clamp-2">
                          <Link className="card__link" href={`/candidatures/${item.id}`}>
                            {item.title}
                          </Link>
                        </h3>
                        <StatusBadge kind="application" status={item.status} />
                        <p className="meta">
                          <Icon name={APPLICATION_KIND_ICONS[item.kind]} size="sm" />
                          {APPLICATION_KIND_LABELS[item.kind]}
                          {item.applied_on && (
                            <>
                              <Icon name="Calendar" size="sm" />
                              {formatDay(item.applied_on)}
                            </>
                          )}
                        </p>
                      </li>
                    ))}
                  </ul>
                )}
              </Section>
            </div>

            <div className="card" id="contacts">
              <Section
                title="Contacts"
                icon="Users"
                action={
                  <Link className={buttonClasses({ variant: 'ghost' })} href={`/contacts/nouveau?company_id=${id}`} aria-label="Ajouter un contact">
                    <span className="button__label">
                      <Icon name="Plus" />
                      Ajouter
                    </span>
                  </Link>
                }
              >
                {companyContacts.length === 0 ? (
                  <p className="company-detail__empty">
                    <Icon name="Users" />
                    Aucun contact
                  </p>
                ) : (
                  <ul className="company-detail__list">
                    {companyContacts.map((item) => (
                      <li key={item.id} className="card card--sunken card--interactive company-detail__contact">
                        <CompanyAvatar name={item.name} size="md" />
                        <div className="company-detail__contact-text">
                          <h3 className="company-detail__mini-title">
                            <Link className="card__link" href={`/contacts/${item.id}`}>
                              {item.name}
                            </Link>
                          </h3>
                          {item.role && <p className="meta">{item.role}</p>}
                        </div>
                        <div className="company-detail__contact-actions">
                        {item.email && (
                          <a className={`${buttonClasses({ variant: 'ghost', iconOnly: true })} card__action`} href={`mailto:${item.email}`} aria-label={`Écrire à ${item.name}`}>
                            <span className="button__label">
                              <Icon name="Mail" />
                            </span>
                          </a>
                        )}
                        {item.phone && (
                          <a className={`${buttonClasses({ variant: 'ghost', iconOnly: true })} card__action`} href={`tel:${item.phone}`} aria-label={`Appeler ${item.name}`}>
                            <span className="button__label">
                              <Icon name="Phone" />
                            </span>
                          </a>
                        )}
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </Section>
            </div>
          </div>

          <div className="card" id="modifier">
            <Section title="Modifier l’entreprise" icon="Pencil">
              <CompanyForm company={data} />
            </Section>
          </div>
          <div className="card" id="suppression">
            <Section title="Suppression" icon="Trash2">
              <ConfirmDelete
                label="Supprimer l’entreprise"
                warning="Supprimer cette entreprise supprime aussi ses candidatures et leurs échanges. Ses contacts sont conservés sans entreprise."
                isPending={remove.isPending}
                error={remove.error}
                onConfirm={() => remove.mutate(undefined, { onSuccess: () => router.replace('/entreprises') })}
              />
            </Section>
          </div>
        </>
      )}
    </QueryState>
  );
}

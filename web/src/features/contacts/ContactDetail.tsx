'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useId, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import Button from '@/components/ui/Button';
import ConfirmDelete from '@/components/ui/ConfirmDelete';
import CompanyAvatar from '@/components/ui/CompanyAvatar';
import Icon from '@/components/ui/Icon';
import LiveRegion from '@/components/ui/LiveRegion';
import NotFoundNotice from '@/components/ui/NotFoundNotice';
import QueryState from '@/components/ui/QueryState';
import Section from '@/components/ui/Section';
import StatusBadge from '@/components/ui/StatusBadge';
import { useAllApplications } from '@/features/candidatures/hooks';
import InteractionsSection from '@/features/echanges/InteractionsSection';
import { useCompany } from '@/features/entreprises/hooks';
import type { IconName } from '@/lib/icons.ts';
import { safeHttpUrl } from '@/lib/url';
import ContactActions from './ContactActions';
import ContactForm from './ContactForm';
import { useContact, useDeleteContact } from './hooks';
import '@/assets/css/ContactDetail.css';

const APPLICATION_LIMIT = 5;

function InfoRow({ icon, label, children }: { icon: IconName; label: string; children: ReactNode }) {
  return (
    <li className="contact-detail__row">
      <Icon name={icon} />
      <span className="sr-only">{label} : </span>
      {children}
    </li>
  );
}

export default function ContactDetail({ id }: { id: number }) {
  const router = useRouter();
  const remove = useDeleteContact(id);
  const contact = useContact(id, !remove.isSuccess);
  const data = contact.data;
  const company = useCompany(data?.company_id ?? 0, data?.company_id !== undefined);
  const applications = useAllApplications();
  const [showAll, setShowAll] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [savedMessage, setSavedMessage] = useState('');
  const editPanel = useRef<HTMLDivElement>(null);
  const editButton = useRef<HTMLButtonElement>(null);
  const editId = useId();
  const linkedin = data?.linkedin ? safeHttpUrl(data.linkedin) : undefined;
  const companyApplications = (applications.data ?? []).filter((item) => item.company_id === data?.company_id);
  useEffect(() => {
    if (isEditing) editPanel.current?.querySelector<HTMLElement>('input, select, textarea')?.focus();
  }, [isEditing]);

  function closeEditor(saved = false) {
    setIsEditing(false);
    setSavedMessage(saved ? 'Contact enregistré.' : '');
    editButton.current?.focus();
  }
  const visibleApplications = showAll ? companyApplications : companyApplications.slice(0, APPLICATION_LIMIT);
  const hasCoordinates = Boolean(data?.email || data?.phone || linkedin || data?.source);

  return (
    <QueryState
      isPending={contact.isPending}
      error={contact.error}
      onRetry={() => void contact.refetch()}
      notFound={<NotFoundNotice what="Contact" backHref="/contacts" backLabel="Retour aux contacts" />}
    >
      {data && (
        <>
          <header className="card card--sunken contact-detail__hero">
            <CompanyAvatar name={data.name} size="lg" />
            <div className="contact-detail__identity">
              <h1 className="contact-detail__name">{data.name}</h1>
              {data.role && <p className="contact-detail__role">{data.role}</p>}
              {data.company_id !== undefined && company.data && (
                <p className="contact-detail__company">
                  <Icon name="Building2" />
                  <Link href={`/entreprises/${data.company_id}`}>{company.data.name}</Link>
                </p>
              )}
            </div>
            <ContactActions contact={data} />
          </header>
          <div className="contact-detail__manage">
            <Button ref={editButton} icon="Pencil" aria-expanded={isEditing} aria-controls={editId} onClick={() => (isEditing ? closeEditor() : (setSavedMessage(''), setIsEditing(true)))}>
              {isEditing ? 'Fermer la modification' : 'Modifier'}
            </Button>
            <ConfirmDelete
              label="Supprimer le contact"
              warning="Supprimer ce contact ? Ses échanges sont conservés, sans contact associé."
              isPending={remove.isPending}
              error={remove.error}
              onConfirm={() => remove.mutate(undefined, { onSuccess: () => router.replace('/contacts') })}
            />
          </div>
          <LiveRegion className="contact-detail__saved">{savedMessage}</LiveRegion>
          <div id={editId} ref={editPanel} hidden={!isEditing}>
            {isEditing && <ContactForm contact={data} onSaved={() => closeEditor(true)} />}
          </div>
          <div className="contact-detail__split">
            <div className="contact-detail__column">
              <div className="card">
                <Section title="Coordonnées" icon="Mail">
                  {hasCoordinates ? (
                    <ul className="contact-detail__rows">
                      {data.email && (
                        <InfoRow icon="Mail" label="E-mail">
                          <a href={`mailto:${data.email}`}>{data.email}</a>
                        </InfoRow>
                      )}
                      {data.phone && (
                        <InfoRow icon="Phone" label="Téléphone">
                          <a href={`tel:${data.phone.replace(/[^\d+]/g, '')}`}>{data.phone}</a>
                        </InfoRow>
                      )}
                      {linkedin && (
                        <InfoRow icon="Link" label="LinkedIn">
                          <a href={linkedin} target="_blank" rel="noopener noreferrer">
                            Profil LinkedIn<span className="sr-only"> (nouvel onglet)</span>
                          </a>
                        </InfoRow>
                      )}
                      {data.source && (
                        <InfoRow icon="MapPin" label="Source">
                          {data.source}
                        </InfoRow>
                      )}
                    </ul>
                  ) : (
                    <p className="contact-detail__empty">Aucune coordonnée.</p>
                  )}
                </Section>
              </div>
              {data.company_id !== undefined && company.data && (
                <div className="card">
                  <Section title="Entreprise" icon="Building2">
                    <Link className="contact-detail__company-card" href={`/entreprises/${data.company_id}`}>
                      <CompanyAvatar name={company.data.name} />
                      <span className="contact-detail__company-text">
                        <span className="contact-detail__company-name">{company.data.name}</span>
                        {(company.data.city || company.data.sector) && (
                          <span className="contact-detail__company-meta">{[company.data.city, company.data.sector].filter(Boolean).join(' · ')}</span>
                        )}
                      </span>
                      <Icon name="ChevronRight" />
                    </Link>
                  </Section>
                </div>
              )}
              {data.company_id !== undefined && (
                <div className="card">
                  <Section title="Candidatures liées" icon="Briefcase">
                    {companyApplications.length === 0 ? (
                      <p className="contact-detail__empty">Aucune candidature dans cette entreprise.</p>
                    ) : (
                      <ul className="contact-detail__rows">
                        {visibleApplications.map((item) => (
                          <li key={item.id} className="contact-detail__application">
                            <Link href={`/candidatures/${item.id}`}>{item.title}</Link>
                            <StatusBadge kind="application" status={item.status} />
                          </li>
                        ))}
                      </ul>
                    )}
                    {companyApplications.length > APPLICATION_LIMIT && (
                      <Button variant="ghost" icon={showAll ? 'ChevronDown' : 'ChevronRight'} aria-expanded={showAll} onClick={() => setShowAll((current) => !current)}>
                        {showAll ? 'Voir moins' : `Voir les ${companyApplications.length - APPLICATION_LIMIT} autres`}
                      </Button>
                    )}
                  </Section>
                </div>
              )}
              {data.notes && (
                <div className="card">
                  <Section title="Notes" icon="FileText">
                    <p className="contact-detail__notes">{data.notes}</p>
                  </Section>
                </div>
              )}
            </div>
            <InteractionsSection scope={{ contactId: id }} />
          </div>
        </>
      )}
    </QueryState>
  );
}

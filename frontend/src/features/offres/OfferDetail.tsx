'use client';

import Link from 'next/link';
import { useId, useRef, useState } from 'react';
import Badge from '@/components/ui/Badge';
import Button from '@/components/ui/Button';
import CompanyAvatar from '@/components/ui/CompanyAvatar';
import Icon from '@/components/ui/Icon';
import NotFoundNotice from '@/components/ui/NotFoundNotice';
import Notice from '@/components/ui/Notice';
import QueryState from '@/components/ui/QueryState';
import ScoreRing from '@/components/ui/ScoreRing';
import StatusBadge from '@/components/ui/StatusBadge';
import { errorMessage } from '@/lib/api/errors';
import { formatDate, formatDay } from '@/lib/format';
import { OFFER_KIND_LABELS, OFFER_REMOTE_LABELS } from '@/lib/labels';
import { sourceLabel } from '@/lib/sources';
import { safeHttpUrl } from '@/lib/url';
import { OFFER_KIND_ICONS, offerSourceIcon, REMOTE_ICONS } from '@/lib/visual';
import { formatMonths, formatStart } from './dates';
import DiscardForm from './DiscardForm';
import { useDiscardOffer, useOffer, useRetainOffer } from './hooks';
import { parseRecap } from './recap';
import '@/assets/css/OfferDetail.css';

export default function OfferDetail({ id }: { id: number }) {
  const query = useOffer(id);
  const retain = useRetainOffer(id);
  const discard = useDiscardOffer(id);
  const [isDiscarding, setIsDiscarding] = useState(false);
  const discardButton = useRef<HTMLButtonElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const discardFormId = useId();
  const offer = query.data;
  const url = offer ? safeHttpUrl(offer.url) : undefined;
  const start = formatStart(offer?.start_on);
  const duration = formatMonths(offer?.duration_months);
  const recap = parseRecap(offer?.description ?? '');

  function focusHeading() {
    heading.current?.focus();
  }

  function handleCancel() {
    setIsDiscarding(false);
    discardButton.current?.focus();
  }

  return (
    <QueryState
      isPending={query.isPending}
      error={query.error}
      onRetry={() => void query.refetch()}
      notFound={<NotFoundNotice what="Offre" backHref="/offres" backLabel="Retour aux offres" />}
    >
      {offer && (
        <div className="offer-detail">
          <Link className="offer-detail__back" href="/offres">
            <Icon name="ArrowLeft" size="sm" />
            Retour aux offres
          </Link>

          <header className="offer-detail__head">
            <div className="offer-detail__identity">
              <CompanyAvatar name={offer.company_name} size="md" />
              <div className="offer-detail__text">
                <h1 ref={heading} tabIndex={-1} className="offer-detail__title">{offer.title}</h1>
                <p className="offer-detail__company">{offer.company_name}</p>
                <ul className="chip-list" aria-label="Caractéristiques">
                  <li>
                    <Badge tone="neutral" icon={OFFER_KIND_ICONS[offer.kind]}>
                      {OFFER_KIND_LABELS[offer.kind]}
                    </Badge>
                  </li>
                  <li>
                    <StatusBadge kind="offer" status={offer.status} />
                  </li>
                  {offer.level && (
                    <li>
                      <Badge tone="neutral" icon="Award">
                        <span className="sr-only">Niveau : </span>
                        {offer.level}
                      </Badge>
                    </li>
                  )}
                </ul>
                {offer.score_reason && (
                  <div className="offer-detail__reason">
                    <p className="offer-detail__reason-label">Raison du score</p>
                    <p className="measure">{offer.score_reason}</p>
                  </div>
                )}
              </div>
            </div>
            <ScoreRing score={offer.score} size="lg" />
          </header>

          {offer.status === 'nouvelle' && (
            <div className="offer-detail__actions">
              <Button variant="primary" icon="Check" onClick={() => retain.mutate(undefined, { onSuccess: focusHeading })} pending={retain.isPending} pendingLabel="Enregistrement…" disabled={discard.isPending}>
                Retenir
              </Button>
              <Button ref={discardButton} icon="X" onClick={() => setIsDiscarding((value) => !value)} aria-expanded={isDiscarding} aria-controls={isDiscarding ? discardFormId : undefined} disabled={retain.isPending}>
                Écarter
              </Button>
            </div>
          )}
          {retain.isError && <Notice tone="danger">{errorMessage(retain.error)}</Notice>}
          {offer.status === 'nouvelle' && isDiscarding && (
            <DiscardForm
              id={discardFormId}
              title={offer.title}
              isPending={discard.isPending}
              error={discard.error}
              onSubmit={(reason) => discard.mutate(reason, { onSuccess: focusHeading })}
              onCancel={handleCancel}
            />
          )}
          {offer.status === 'retenue' && retain.data && (
            <Notice tone="success">
              Offre retenue. <Link href={`/candidatures/${retain.data.application.id}`}>Voir la candidature</Link>
            </Notice>
          )}
          {offer.status === 'ecartee' && offer.discard_reason && (
            <Notice tone="warning">Raison de l’écart : {offer.discard_reason}</Notice>
          )}

          <section className="card offer-detail__block">
            <h2 className="offer-detail__block-title">
              <Icon name="FileText" className="offer-detail__icon" />
              Récap de l’offre
            </h2>
            {recap.length > 0 ? (
              <div className="offer-detail__description">
                {recap.map((line, index) => (
                  <p className="measure" key={index}>
                    {line.label && <strong>{line.label} </strong>}
                    {line.text}
                  </p>
                ))}
              </div>
            ) : (
              <p className="offer-detail__empty">Pas encore de récap pour cette offre.</p>
            )}
          </section>

          <div className="offer-detail__grid">
            <section className="card offer-detail__block">
              <h2 className="offer-detail__block-title">
                <Icon name="Info" className="offer-detail__icon" />
                Infos clés
              </h2>
              <ul className="offer-detail__facts">
                {start && (
                  <li>
                    <Icon name="CalendarClock" size="sm" />
                    {start}
                  </li>
                )}
                {duration && (
                  <li>
                    <Icon name="Clock" size="sm" />
                    {duration}
                  </li>
                )}
                {offer.city && (
                  <li>
                    <Icon name="MapPin" size="sm" />
                    {offer.city}
                  </li>
                )}
                {offer.remote && (
                  <li>
                    <Icon name={REMOTE_ICONS[offer.remote]} size="sm" />
                    {OFFER_REMOTE_LABELS[offer.remote]}
                  </li>
                )}
                <li>
                  <Icon name={offerSourceIcon(offer.source)} size="sm" />
                  <span className="sr-only">Source : </span>
                  {sourceLabel(offer.source)}
                </li>
                {offer.published_on && (
                  <li>
                    <Icon name="Send" size="sm" />
                    Publiée le {formatDay(offer.published_on)}
                  </li>
                )}
                {offer.found_at && (
                  <li>
                    <Icon name="Search" size="sm" />
                    Trouvée le {formatDate(offer.found_at)}
                  </li>
                )}
              </ul>
              {url && (
                <a className="offer-detail__link" href={url} target="_blank" rel="noopener noreferrer">
                  <Icon name="ExternalLink" size="sm" />
                  Voir l’offre d’origine<span className="sr-only"> (nouvel onglet)</span>
                </a>
              )}
            </section>

            {offer.tech.length > 0 && (
              <section className="card offer-detail__block">
                <h2 className="offer-detail__block-title">
                  <Icon name="Wrench" className="offer-detail__icon" />
                  Technologies
                </h2>
                <ul className="chip-list">
                  {offer.tech.map((tech) => (
                    <li className="chip" key={tech}>
                      {tech}
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </div>
        </div>
      )}
    </QueryState>
  );
}

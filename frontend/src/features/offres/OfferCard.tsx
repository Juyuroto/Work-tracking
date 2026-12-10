'use client';

import Link from 'next/link';
import { useId, useRef, useState } from 'react';
import Badge from '@/components/ui/Badge';
import Button from '@/components/ui/Button';
import CompanyAvatar from '@/components/ui/CompanyAvatar';
import Icon from '@/components/ui/Icon';
import Notice from '@/components/ui/Notice';
import StatusBadge from '@/components/ui/StatusBadge';
import { errorMessage } from '@/lib/api/errors';
import type { Offer } from '@/lib/api/types';
import { formatDate, formatDay, formatRelative } from '@/lib/format';
import { OFFER_KIND_LABELS, OFFER_REMOTE_LABELS } from '@/lib/labels';
import { scoreLevel } from '@/lib/score';
import { safeHttpUrl } from '@/lib/url';
import { OFFER_KIND_ICONS, offerSourceIcon, REMOTE_ICONS } from '@/lib/visual';
import { formatMonths, formatStart } from './dates';
import DiscardForm from './DiscardForm';
import { useDiscardOffer, useRetainOffer } from './hooks';
import ScoreBadge from './ScoreBadge';
import '@/assets/css/OfferCard.css';

export interface OfferAnnouncement {
  message: string;
  href?: string;
}

interface OfferCardProps {
  offer: Offer;
  onAnnounce: (announcement: OfferAnnouncement) => void;
}

const VISIBLE_TECH = 4;

export default function OfferCard({ offer, onAnnounce }: OfferCardProps) {
  const [isDiscarding, setIsDiscarding] = useState(false);
  const retain = useRetainOffer(offer.id);
  const discard = useDiscardOffer(offer.id);
  const url = safeHttpUrl(offer.url);
  const discardButton = useRef<HTMLButtonElement>(null);
  const discardFormId = useId();
  const titleId = `offer-${offer.id}-title`;
  const dateIso = offer.found_at ?? offer.published_on ?? offer.created_at;
  const dateDetails = [
    offer.published_on && `Publiée le ${formatDay(offer.published_on)}`,
    offer.found_at && `Trouvée le ${formatDate(offer.found_at)}`,
  ]
    .filter(Boolean)
    .join(' · ');
  const start = formatStart(offer.start_on);
  const duration = formatMonths(offer.duration_months);
  const hiddenTech = Math.max(0, offer.tech.length - VISIBLE_TECH);

  function handleRetain() {
    retain.mutate(undefined, {
      onSuccess: ({ application }) =>
        onAnnounce({ message: `Offre « ${offer.title} » retenue.`, href: `/candidatures/${application.id}` }),
    });
  }

  function handleDiscard(reason: string) {
    discard.mutate(reason, { onSuccess: () => onAnnounce({ message: `Offre « ${offer.title} » écartée.` }) });
  }

  function handleCancel() {
    setIsDiscarding(false);
    discardButton.current?.focus();
  }

  return (
    <article className={`card card--interactive offer-card offer-card--${scoreLevel(offer.score).tone}`} aria-labelledby={titleId}>
      <div className="offer-card__head">
        <CompanyAvatar name={offer.company_name} />
        <div className="offer-card__heading">
          <h2 id={titleId} className="offer-card__title clamp-2">
            <Link href={`/offres/${offer.id}`} className="card__link">
              {offer.title}
            </Link>
            {url && (
              <a href={url} target="_blank" rel="noopener noreferrer" className="card__action offer-card__external">
                <Icon name="ExternalLink" size="sm" />
                <span className="sr-only">Voir l’annonce « {offer.title} » (nouvel onglet)</span>
              </a>
            )}
          </h2>
          <p className="offer-card__company">{offer.company_name}</p>
        </div>
        <ScoreBadge score={offer.score} />
      </div>

      <ul className="chip-list" aria-label="Caractéristiques">
        <li>
          <Badge tone="neutral" icon={OFFER_KIND_ICONS[offer.kind]}>
            {OFFER_KIND_LABELS[offer.kind]}
          </Badge>
        </li>
        {offer.city && (
          <li>
            <Badge tone="neutral" icon="MapPin">
              {offer.city}
            </Badge>
          </li>
        )}
        {offer.remote && (
          <li>
            <Badge tone="neutral" icon={REMOTE_ICONS[offer.remote]}>
              {OFFER_REMOTE_LABELS[offer.remote]}
            </Badge>
          </li>
        )}
        {offer.level && (
          <li>
            <Badge tone="neutral" icon="GraduationCap">
              <span className="sr-only">Niveau : </span>
              {offer.level}
            </Badge>
          </li>
        )}
        {start && (
          <li>
            <Badge tone="neutral" icon="Calendar">
              {start}
            </Badge>
          </li>
        )}
        {duration && (
          <li>
            <Badge tone="neutral" icon="Timer">
              <span className="sr-only">Durée : </span>
              {duration}
            </Badge>
          </li>
        )}
        {offer.status !== 'nouvelle' && (
          <li>
            <StatusBadge kind="offer" status={offer.status} />
          </li>
        )}
      </ul>

      {offer.score_reason && (
        <details className="offer-card__reason card__action">
          <summary className="offer-card__reason-summary">
            <Icon name="Info" size="sm" />
            <span>Raison du score</span>
            <Icon name="ChevronDown" size="sm" className="offer-card__reason-chevron" />
          </summary>
          <p>{offer.score_reason}</p>
        </details>
      )}

      {offer.tech.length > 0 && (
        <ul className="chip-list offer-card__tech" aria-label="Technologies">
          {offer.tech.map((tech, index) => (
            <li className={index < VISIBLE_TECH ? 'chip' : 'chip offer-card__tech-item--extra'} key={tech}>
              {tech}
            </li>
          ))}
          {hiddenTech > 0 && (
            <li className="chip" aria-hidden="true">
              +{hiddenTech}
            </li>
          )}
        </ul>
      )}

      <p className="meta-list">
        <span className="meta">
          <Icon name={offerSourceIcon(offer.source)} size="sm" />
          <span className="sr-only">Source : </span>
          {offer.source}
        </span>
        <span className="meta">
          <Icon name="Clock" size="sm" />
          <time dateTime={dateIso} title={dateDetails || formatDate(dateIso)}>
            {formatRelative(dateIso)}
          </time>
          {dateDetails && <span className="sr-only"> ({dateDetails})</span>}
        </span>
      </p>

      {offer.status === 'ecartee' && offer.discard_reason && (
        <p className="meta-list">
          <span className="meta">
            <Icon name="EyeOff" size="sm" />
            Raison de l’écart : {offer.discard_reason}
          </span>
        </p>
      )}

      {retain.isError && (
        <div className="card__action">
          <Notice tone="danger">{errorMessage(retain.error)}</Notice>
        </div>
      )}

      {offer.status === 'nouvelle' && (
        <div className="offer-card__actions card__action">
          <Button variant="primary" icon="Check" onClick={handleRetain} pending={retain.isPending} aria-label={`Retenir ${offer.title}`} pendingLabel="Enregistrement…" disabled={discard.isPending}>
            Retenir
          </Button>
          <Button ref={discardButton} icon="X" aria-label={`Écarter ${offer.title}`} onClick={() => setIsDiscarding((value) => !value)} aria-expanded={isDiscarding} aria-controls={isDiscarding ? discardFormId : undefined} disabled={retain.isPending}>
            Écarter
          </Button>
        </div>
      )}

      {offer.status === 'nouvelle' && isDiscarding && (
        <div className="card__action">
          <DiscardForm
            id={discardFormId}
            title={offer.title}
            isPending={discard.isPending}
            error={discard.error}
            onSubmit={handleDiscard}
            onCancel={handleCancel}
          />
        </div>
      )}
    </article>
  );
}

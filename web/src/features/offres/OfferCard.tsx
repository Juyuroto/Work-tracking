'use client';

import { useId, useRef, useState } from 'react';
import Badge from '@/components/ui/Badge';
import Button from '@/components/ui/Button';
import Notice from '@/components/ui/Notice';
import { errorMessage } from '@/lib/api/errors';
import type { Offer } from '@/lib/api/types';
import { formatDate, formatDay } from '@/lib/format';
import { OFFER_KIND_LABELS, OFFER_REMOTE_LABELS, OFFER_STATUS_LABELS } from '@/lib/labels';
import { safeHttpUrl } from '@/lib/url';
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

export default function OfferCard({ offer, onAnnounce }: OfferCardProps) {
  const [isDiscarding, setIsDiscarding] = useState(false);
  const retain = useRetainOffer(offer.id);
  const discard = useDiscardOffer(offer.id);
  const url = safeHttpUrl(offer.url);
  const discardButton = useRef<HTMLButtonElement>(null);
  const discardFormId = useId();
  const place = [offer.city, offer.remote && OFFER_REMOTE_LABELS[offer.remote]].filter(Boolean).join(' · ');
  const titleId = `offer-${offer.id}-title`;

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
    <article className="offer-card" aria-labelledby={titleId}>
      <div className="offer-card__head">
        <div className="offer-card__heading">
          <h2 id={titleId} className="offer-card__title">
            {url ? (
              <a href={url} target="_blank" rel="noopener noreferrer">
                {offer.title}
                <span className="sr-only"> (nouvel onglet)</span>
              </a>
            ) : (
              offer.title
            )}
          </h2>
          <p className="offer-card__company">{offer.company_name}</p>
        </div>
        <div className="offer-card__badges">
          <ScoreBadge score={offer.score} />
          {offer.status !== 'nouvelle' && <Badge tone={offer.status === 'retenue' ? 'success' : 'neutral'}>{OFFER_STATUS_LABELS[offer.status]}</Badge>}
        </div>
      </div>

      <p className="offer-card__meta">
        {[OFFER_KIND_LABELS[offer.kind], place].filter(Boolean).join(' · ')}
      </p>
      {offer.score_reason && <p className="offer-card__reason">{offer.score_reason}</p>}
      {offer.tech.length > 0 && (
        <ul className="offer-card__tech" aria-label="Technologies">
          {offer.tech.map((tech) => (
            <li className="offer-card__chip" key={tech}>
              {tech}
            </li>
          ))}
        </ul>
      )}
      <p className="offer-card__meta">
        Source : {offer.source}
        {offer.published_on && ` · Publiée le ${formatDay(offer.published_on)}`}
        {offer.found_at && ` · Trouvée le ${formatDate(offer.found_at)}`}
      </p>
      {offer.status === 'ecartee' && offer.discard_reason && (
        <p className="offer-card__meta">Raison de l’écart : {offer.discard_reason}</p>
      )}

      {retain.isError && <Notice tone="danger">{errorMessage(retain.error)}</Notice>}

      {offer.status === 'nouvelle' && (
        <div className="offer-card__actions">
          <Button variant="primary" onClick={handleRetain} pending={retain.isPending} aria-label={`Retenir ${offer.title}`} pendingLabel="Enregistrement…" disabled={discard.isPending}>
            Retenir
          </Button>
          <Button ref={discardButton} variant="danger" aria-label={`Écarter ${offer.title}`} onClick={() => setIsDiscarding((value) => !value)} aria-expanded={isDiscarding} aria-controls={isDiscarding ? discardFormId : undefined} disabled={retain.isPending}>
            Écarter
          </Button>
        </div>
      )}

      {offer.status === 'nouvelle' && isDiscarding && (
        <DiscardForm
          id={discardFormId}
          title={offer.title}
          isPending={discard.isPending}
          error={discard.error}
          onSubmit={handleDiscard}
          onCancel={handleCancel}
        />
      )}
    </article>
  );
}

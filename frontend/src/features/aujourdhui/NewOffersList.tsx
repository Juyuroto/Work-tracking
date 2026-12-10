import Link from 'next/link';
import CompanyAvatar from '@/components/ui/CompanyAvatar';
import Icon from '@/components/ui/Icon';
import ScoreRing from '@/components/ui/ScoreRing';
import type { Offer } from '@/lib/api/types';
import { OFFER_KIND_LABELS } from '@/lib/labels';
import { sourceLabel } from '@/lib/sources';
import { safeHttpUrl } from '@/lib/url';
import { OFFER_KIND_ICONS, offerSourceIcon } from '@/lib/visual';
import OfferFacts from '@/features/offres/OfferFacts';
import '@/assets/css/NewOffersList.css';

export default function NewOffersList({ offers }: { offers: Offer[] }) {
  return (
    <ul className="new-offers-list">
      {offers.map((offer) => {
        const url = safeHttpUrl(offer.url);
        return (
          <li className="new-offers-list__item card--interactive" key={offer.id}>
            <CompanyAvatar name={offer.company_name} />
            <div className="new-offers-list__main">
              <p className="new-offers-list__title">
                <Link href={`/offres/${offer.id}`} className="card__link">
                  {offer.title}
                </Link>
                {url && (
                  <a href={url} target="_blank" rel="noopener noreferrer" className="card__action new-offers-list__external">
                    <Icon name="ExternalLink" size="sm" />
                    <span className="sr-only">Voir l’annonce « {offer.title} » (nouvel onglet)</span>
                  </a>
                )}
              </p>
              <p className="new-offers-list__company">{offer.company_name}</p>
              <ul className="new-offers-list__chips">
                {offer.city && (
                  <li className="new-offers-list__chip">
                    <Icon name="MapPin" size="sm" />
                    {offer.city}
                  </li>
                )}
                <li className="new-offers-list__chip">
                  <Icon name={OFFER_KIND_ICONS[offer.kind]} size="sm" />
                  {OFFER_KIND_LABELS[offer.kind]}
                </li>
                <OfferFacts offer={offer} />
                <li className="new-offers-list__chip">
                  <Icon name={offerSourceIcon(offer.source)} size="sm" />
                  {sourceLabel(offer.source)}
                </li>
              </ul>
              {offer.score_reason && <p className="new-offers-list__reason clamp-2">{offer.score_reason}</p>}
            </div>
            <ScoreRing score={offer.score} />
          </li>
        );
      })}
    </ul>
  );
}

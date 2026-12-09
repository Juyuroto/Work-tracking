import type { Offer } from '@/lib/api/types';
import { safeHttpUrl } from '@/lib/url';
import ScoreBadge from '@/features/offres/ScoreBadge';
import '@/assets/css/NewOffersList.css';

export default function NewOffersList({ offers }: { offers: Offer[] }) {
  return (
    <ul className="new-offers-list">
      {offers.map((offer) => {
        const url = safeHttpUrl(offer.url);
        return (
          <li className="new-offers-list__item" key={offer.id}>
            <div className="new-offers-list__main">
              {url ? (
                <a className="new-offers-list__title" href={url} target="_blank" rel="noopener noreferrer">
                  {offer.title}
                  <span className="sr-only"> (nouvel onglet)</span>
                </a>
              ) : (
                <span className="new-offers-list__title">{offer.title}</span>
              )}
              <p className="new-offers-list__meta">{[offer.company_name, offer.city].filter(Boolean).join(' · ')}</p>
              {offer.score_reason && <p className="new-offers-list__meta">{offer.score_reason}</p>}
            </div>
            <ScoreBadge score={offer.score} />
          </li>
        );
      })}
    </ul>
  );
}

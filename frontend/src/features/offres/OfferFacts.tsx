import Badge from '@/components/ui/Badge';
import type { Offer } from '@/lib/api/types';
import { formatMonths, formatStart } from './dates';

interface OfferFactsProps {
  offer: Offer;
}

export default function OfferFacts({ offer }: OfferFactsProps) {
  const start = formatStart(offer.start_on);
  const duration = formatMonths(offer.duration_months);

  return (
    <>
      {offer.level && (
        <li>
          <Badge tone="neutral" icon="Award">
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
    </>
  );
}

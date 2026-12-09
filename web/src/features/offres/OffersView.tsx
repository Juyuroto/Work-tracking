'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import PageHeader from '@/components/layout/PageHeader';
import LiveRegion from '@/components/ui/LiveRegion';
import LoadMore from '@/components/ui/LoadMore';
import QueryState from '@/components/ui/QueryState';
import { countLabel, DEFAULT_FILTERS } from './filters';
import type { OfferFilters as Filters } from './filters';
import { useOffers } from './hooks';
import OfferCard from './OfferCard';
import type { OfferAnnouncement } from './OfferCard';
import OfferFilters from './OfferFilters';
import '@/assets/css/OffersView.css';

export default function OffersView() {
  const [filters, setFilters] = useState<Filters>(DEFAULT_FILTERS);
  const [announcement, setAnnouncement] = useState<OfferAnnouncement | null>(null);
  const announcementRef = useRef<HTMLDivElement>(null);
  const { offers, isPending, error, isFetchNextPageError, isFetchingNextPage, hasNextPage, fetchNextPage, refetch } = useOffers(filters);

  useEffect(() => {
    if (announcement) announcementRef.current?.focus();
  }, [announcement]);

  return (
    <>
      <PageHeader title="Offres" description="Offres trouvées par l’agent et saisies à la main." />
      <LiveRegion ref={announcementRef} focusable className="offers-view__announcement">
        {announcement && (
          <p>
            {announcement.message}
            {announcement.href && (
              <>
                {' '}
                <Link href={announcement.href}>Voir la candidature</Link>
              </>
            )}
          </p>
        )}
      </LiveRegion>
      <OfferFilters filters={filters} onChange={setFilters} />
      <LiveRegion className="offers-view__count">{!isPending && !error ? countLabel(offers.length, hasNextPage) : null}</LiveRegion>
      <QueryState isPending={isPending} error={isFetchNextPageError ? null : error} onRetry={() => void refetch()}>
        <ul className="offers-view__list">
          {offers.map((offer) => (
            <li key={offer.id}>
              <OfferCard offer={offer} onAnnounce={setAnnouncement} />
            </li>
          ))}
        </ul>
        <LoadMore
          hasNextPage={hasNextPage}
          isFetching={isFetchingNextPage}
          error={isFetchNextPageError ? error : null}
          onLoadMore={() => void fetchNextPage()}
        />
      </QueryState>
    </>
  );
}

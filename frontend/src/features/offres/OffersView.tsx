'use client';

import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useMemo, useRef, useState } from 'react';
import PageHeader from '@/components/layout/PageHeader';
import EmptyState from '@/components/ui/EmptyState';
import Icon from '@/components/ui/Icon';
import LiveRegion from '@/components/ui/LiveRegion';
import LoadMore from '@/components/ui/LoadMore';
import QueryState from '@/components/ui/QueryState';
import Skeleton from '@/components/ui/Skeleton';
import { countLabel } from './filters';
import type { OfferFilters as Filters } from './filters';
import { filtersFromParams, filtersToParams } from './filtersParams';
import { useOffers } from './hooks';
import OfferCard from './OfferCard';
import type { OfferAnnouncement } from './OfferCard';
import OfferFilters from './OfferFilters';
import '@/assets/css/OffersView.css';

export default function OffersView() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const filters = useMemo(() => filtersFromParams(searchParams), [searchParams]);
  const [announcement, setAnnouncement] = useState<OfferAnnouncement | null>(null);
  const announcementRef = useRef<HTMLDivElement>(null);
  const { offers, isPending, error, isFetchNextPageError, isFetchingNextPage, hasNextPage, fetchNextPage, refetch } = useOffers(filters);

  function handleFilters(next: Filters) {
    const query = filtersToParams(next).toString();
    router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
  }

  useEffect(() => {
    if (announcement) announcementRef.current?.focus();
  }, [announcement]);

  return (
    <>
      <PageHeader title="Offres" icon="Search" description="Offres trouvées par l’agent et saisies à la main." />
      <LiveRegion ref={announcementRef} focusable className="offers-view__announcement">
        {announcement && (
          <p className="offers-view__message">
            <Icon name="CircleCheck" />
            {announcement.message}
            {announcement.href && (
              <>
                {' '}
                <Link href={announcement.href}>
                  Voir la candidature
                  <Icon name="ArrowRight" size="sm" />
                </Link>
              </>
            )}
          </p>
        )}
      </LiveRegion>
      <OfferFilters filters={filters} onChange={handleFilters} />
      <LiveRegion className="offers-view__count">
        {!isPending && !error && (
          <>
            <span className="offers-view__count-pill" aria-hidden="true">
              <Icon name="Inbox" size="sm" />
              <strong>{offers.length}{hasNextPage ? '+' : ''}</strong>
              {offers.length > 1 ? 'offres' : 'offre'}
            </span>
            <span className="sr-only">{countLabel(offers.length, hasNextPage)}</span>
          </>
        )}
      </LiveRegion>
      <QueryState
        isPending={isPending}
        error={isFetchNextPageError ? null : error}
        onRetry={() => void refetch()}
        skeleton={
          <div className="grid-cards offers-view__grid offers-view__skeletons" aria-hidden="true">
            <Skeleton shape="card" count={6} />
          </div>
        }
      >
        {offers.length === 0 && (
          <EmptyState icon="SearchX" title="Aucune offre" description="Aucune offre ne correspond à ces filtres." />
        )}
        {offers.length > 0 && (
          <ul className="grid-cards offers-view__grid">
            {offers.map((offer) => (
              <li className="offers-view__item" key={offer.id}>
                <OfferCard offer={offer} onAnnounce={setAnnouncement} />
              </li>
            ))}
          </ul>
        )}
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

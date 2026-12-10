import type { Metadata } from 'next';
import { Suspense } from 'react';
import PageHeader from '@/components/layout/PageHeader';
import Skeleton from '@/components/ui/Skeleton';
import OffersView from '@/features/offres/OffersView';

export const metadata: Metadata = { title: 'Offres' };

export default function OffersPage() {
  return (
    <Suspense
      fallback={
        <>
          <PageHeader title="Offres" icon="Search" description="Offres trouvées par l’agent et saisies à la main." />
          <div className="grid-cards offers-view__grid offers-view__skeletons" aria-hidden="true">
            <Skeleton shape="card" count={6} />
          </div>
        </>
      }
    >
      <OffersView />
    </Suspense>
  );
}

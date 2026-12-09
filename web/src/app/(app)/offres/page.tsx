import type { Metadata } from 'next';
import OffersView from '@/features/offres/OffersView';

export const metadata: Metadata = { title: 'Offres' };

export default function OffersPage() {
  return <OffersView />;
}

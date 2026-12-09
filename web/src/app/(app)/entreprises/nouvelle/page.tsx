import type { Metadata } from 'next';
import NewCompanyView from '@/features/entreprises/NewCompanyView';

export const metadata: Metadata = { title: 'Nouvelle entreprise' };

export default function NewCompanyPage() {
  return <NewCompanyView />;
}

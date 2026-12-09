import type { Metadata } from 'next';
import CompaniesView from '@/features/entreprises/CompaniesView';

export const metadata: Metadata = { title: 'Entreprises' };

export default function CompaniesPage() {
  return <CompaniesView />;
}

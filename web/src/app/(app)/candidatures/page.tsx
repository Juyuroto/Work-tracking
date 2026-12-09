import type { Metadata } from 'next';
import ApplicationsView from '@/features/candidatures/ApplicationsView';

export const metadata: Metadata = { title: 'Candidatures' };

export default function ApplicationsPage() {
  return <ApplicationsView />;
}

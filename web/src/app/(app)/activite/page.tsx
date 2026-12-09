import type { Metadata } from 'next';
import ActivityView from '@/features/activite/ActivityView';

export const metadata: Metadata = { title: 'Activité' };

export default function ActivityPage() {
  return <ActivityView />;
}

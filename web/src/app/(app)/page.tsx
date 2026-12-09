import type { Metadata } from 'next';
import TodayView from '@/features/aujourdhui/TodayView';

export const metadata: Metadata = { title: 'Aujourd’hui' };

export default function TodayPage() {
  return <TodayView />;
}

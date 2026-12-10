import type { Metadata } from 'next';
import PlatformsView from '@/features/plateformes/PlatformsView';

export const metadata: Metadata = { title: 'Plateformes' };

export default function PlatformsPage() {
  return <PlatformsView />;
}

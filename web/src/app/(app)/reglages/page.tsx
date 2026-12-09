import type { Metadata } from 'next';
import SettingsView from '@/features/reglages/SettingsView';

export const metadata: Metadata = { title: 'Réglages' };

export default function SettingsPage() {
  return <SettingsView />;
}

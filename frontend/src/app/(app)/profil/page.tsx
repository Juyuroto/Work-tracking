import type { Metadata } from 'next';
import ProfileView from '@/features/profil/ProfileView';

export const metadata: Metadata = { title: 'Profil' };

export default function ProfilePage() {
  return <ProfileView />;
}

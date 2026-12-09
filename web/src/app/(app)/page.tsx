import { redirect } from 'next/navigation';
import { HOME_ROUTE } from '@/lib/session';

export default function HomePage() {
  redirect(HOME_ROUTE);
}

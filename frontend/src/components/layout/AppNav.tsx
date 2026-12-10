'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { usePathname, useRouter } from 'next/navigation';
import { api } from '@/lib/api/client';
import { unwrap } from '@/lib/api/request';
import { LOGIN_ROUTE } from '@/lib/session';
import BottomNav from './BottomNav';
import SidebarNav from './SidebarNav';
import '@/assets/css/AppNav.css';

export default function AppNav() {
  const pathname = usePathname();
  const router = useRouter();
  const queryClient = useQueryClient();
  const logout = useMutation({
    mutationFn: () => unwrap(api.POST('/api/v1/auth/logout')),
    onSettled: () => {
      queryClient.clear();
      router.replace(LOGIN_ROUTE);
    },
  });
  const nav = { pathname, onLogout: () => logout.mutate(), isLoggingOut: logout.isPending };

  return (
    <>
      <div className="app-nav__sidebar">
        <SidebarNav {...nav} />
      </div>
      <div className="app-nav__bottom">
        <BottomNav {...nav} />
      </div>
    </>
  );
}

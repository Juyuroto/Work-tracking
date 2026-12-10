'use client';

import Link from 'next/link';
import { useId, useState } from 'react';
import Icon from '@/components/ui/Icon';
import { SHEET_LINKS, TAB_LINKS, isActive, isAnyActive } from '@/lib/navigation.ts';
import MoreSheet from './MoreSheet';
import '@/assets/css/BottomNav.css';

interface BottomNavProps {
  pathname: string;
  onLogout: () => void;
  isLoggingOut: boolean;
}

export default function BottomNav({ pathname, onLogout, isLoggingOut }: BottomNavProps) {
  const [isOpen, setIsOpen] = useState(false);
  const sheetId = useId();
  const isMoreActive = isAnyActive(pathname, SHEET_LINKS);

  return (
    <nav className="bottom-nav" aria-label="Navigation principale">
      <ul className="bottom-nav__list">
        {TAB_LINKS.map(({ href, label, icon }) => (
          <li key={href}>
            <Link className="bottom-nav__tab" href={href} aria-current={isActive(pathname, href) ? 'page' : undefined}>
              <Icon name={icon} size="lg" />
              <span className="bottom-nav__label">{label}</span>
            </Link>
          </li>
        ))}
        <li>
          <button
            className="bottom-nav__tab"
            type="button"
            aria-expanded={isOpen}
            aria-controls={sheetId}
            aria-haspopup="dialog"
            data-active={isMoreActive || undefined}
            onClick={() => setIsOpen(true)}
          >
            <Icon name="Ellipsis" size="lg" />
            <span className="bottom-nav__label">Plus</span>
          </button>
        </li>
      </ul>
      <MoreSheet
        id={sheetId}
        isOpen={isOpen}
        pathname={pathname}
        onClose={() => setIsOpen(false)}
        onLogout={onLogout}
        isLoggingOut={isLoggingOut}
      />
    </nav>
  );
}

'use client';

import Link from 'next/link';
import { useEffect, useRef } from 'react';
import Icon from '@/components/ui/Icon';
import { SHEET_LINKS, isActive } from '@/lib/navigation.ts';
import '@/assets/css/MoreSheet.css';

interface MoreSheetProps {
  id: string;
  isOpen: boolean;
  pathname: string;
  onClose: () => void;
  onLogout: () => void;
  isLoggingOut: boolean;
}

export default function MoreSheet({ id, isOpen, pathname, onClose, onLogout, isLoggingOut }: MoreSheetProps) {
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const element = dialog.current;
    if (!element) return;
    if (isOpen && !element.open) element.showModal();
    if (!isOpen && element.open) element.close();
  }, [isOpen]);

  useEffect(() => {
    const query = window.matchMedia('(min-width: 768px)');
    const handleChange = (event: MediaQueryListEvent) => {
      if (event.matches) onClose();
    };
    query.addEventListener('change', handleChange);
    return () => query.removeEventListener('change', handleChange);
  }, [onClose]);

  return (
    <dialog
      ref={dialog}
      id={id}
      className="more-sheet"
      aria-label="Plus"
      onClose={onClose}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="more-sheet__panel">
        <ul className="more-sheet__list">
          {SHEET_LINKS.map(({ href, label, icon }) => (
            <li key={href}>
              <Link
                className="more-sheet__row"
                href={href}
                aria-current={isActive(pathname, href) ? 'page' : undefined}
                onClick={onClose}
              >
                <Icon name={icon} size="lg" />
                {label}
              </Link>
            </li>
          ))}
          <li>
            <button className="more-sheet__row" type="button" aria-busy={isLoggingOut || undefined} onClick={onLogout}>
              <Icon name="LogOut" size="lg" />
              {isLoggingOut ? 'Déconnexion…' : 'Se déconnecter'}
            </button>
          </li>
        </ul>
        <button className="more-sheet__close" type="button" onClick={onClose}>
          Fermer
        </button>
      </div>
    </dialog>
  );
}

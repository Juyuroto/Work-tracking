import type { ReactNode } from 'react';
import '@/assets/css/Notice.css';

interface NoticeProps {
  tone: 'danger' | 'success' | 'info';
  children: ReactNode;
}

export default function Notice({ tone, children }: NoticeProps) {
  return (
    <div className={`notice notice--${tone}`} role={tone === 'danger' ? 'alert' : undefined}>
      {children}
    </div>
  );
}

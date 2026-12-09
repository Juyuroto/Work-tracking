import type { ReactNode } from 'react';
import Icon from '@/components/ui/Icon';
import type { IconName } from '@/lib/icons.ts';
import '@/assets/css/PageHeader.css';

interface PageHeaderProps {
  title: string;
  description?: string;
  icon?: IconName;
  children?: ReactNode;
}

export default function PageHeader({ title, description, icon, children }: PageHeaderProps) {
  return (
    <header className="page-header">
      <div className="page-header__identity">
        {icon && (
          <span className="icon-pill">
            <Icon name={icon} />
          </span>
        )}
        <div className="page-header__text">
          <h1 className="page-header__title">{title}</h1>
          {description && <p className="page-header__description">{description}</p>}
        </div>
      </div>
      {children && <div className="page-header__action">{children}</div>}
    </header>
  );
}

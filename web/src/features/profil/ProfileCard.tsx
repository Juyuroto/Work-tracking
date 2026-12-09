import { useId } from 'react';
import type { ReactNode } from 'react';
import Icon from '@/components/ui/Icon';
import type { IconName } from '@/lib/icons.ts';
import type { Tone } from '@/lib/visual.ts';
import '@/assets/css/ProfileCard.css';

interface ProfileCardProps {
  title: string;
  icon: IconName;
  tone?: Tone;
  wide?: boolean;
  children: ReactNode;
}

export default function ProfileCard({ title, icon, tone = 'accent', wide = false, children }: ProfileCardProps) {
  const titleId = useId();
  return (
    <section className={wide ? 'profile-card profile-card--wide' : 'profile-card'} aria-labelledby={titleId}>
      <header className="profile-card__head">
        <span className={`icon-pill tone-${tone}`}>
          <Icon name={icon} />
        </span>
        <h2 className="profile-card__title" id={titleId}>
          {title}
        </h2>
      </header>
      <div className="profile-card__body">{children}</div>
    </section>
  );
}

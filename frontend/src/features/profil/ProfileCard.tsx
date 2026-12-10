import { useEffect, useId, useRef, useState } from 'react';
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
  collapsible?: boolean;
  forceOpen?: boolean;
  count?: number;
  summary?: string;
  children: ReactNode;
}

export default function ProfileCard({
  title,
  icon,
  tone = 'accent',
  wide = false,
  collapsible = false,
  forceOpen = false,
  count,
  summary,
  children,
}: ProfileCardProps) {
  const titleId = useId();
  const details = useRef<HTMLDetailsElement>(null);
  const [open, setOpen] = useState(forceOpen);
  const [wasForced, setWasForced] = useState(forceOpen);
  if (forceOpen !== wasForced) {
    setWasForced(forceOpen);
    if (forceOpen) setOpen(true);
  }

  useEffect(() => {
    if (forceOpen) details.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
  }, [forceOpen]);

  const classes = wide ? 'profile-card profile-card--wide' : 'profile-card';
  const head = (
    <>
      <span className={`icon-pill icon-pill--sm tone-${tone}`}>
        <Icon name={icon} size="sm" />
      </span>
      <h2 className="profile-card__title" id={titleId}>
        {title}
      </h2>
      {count !== undefined && <span className="profile-card__count">{count}</span>}
      {collapsible && summary && <span className="profile-card__summary">{summary}</span>}
      {collapsible && <Icon name="ChevronDown" size="sm" className="profile-card__chevron" />}
    </>
  );
  if (collapsible) {
    return (
      <details
        ref={details}
        className={`${classes} profile-card--collapsible`}
        open={open}
        onToggle={(event) => setOpen(event.currentTarget.open)}
      >
        <summary className="profile-card__head profile-card__head--toggle">{head}</summary>
        <div className="profile-card__body">{children}</div>
      </details>
    );
  }
  return (
    <section className={classes} aria-labelledby={titleId}>
      <header className="profile-card__head">{head}</header>
      <div className="profile-card__body">{children}</div>
    </section>
  );
}

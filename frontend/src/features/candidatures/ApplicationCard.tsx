import Link from 'next/link';
import { useState } from 'react';
import type { Ref } from 'react';
import Badge from '@/components/ui/Badge';
import Button from '@/components/ui/Button';
import CompanyAvatar from '@/components/ui/CompanyAvatar';
import Icon from '@/components/ui/Icon';
import type { Application, ApplicationStatus } from '@/lib/api/types';
import { formatDay } from '@/lib/format';
import { APPLICATION_KIND_LABELS, APPLICATION_STATUS_LABELS, APPLICATION_STATUSES } from '@/lib/labels';
import { safeHttpUrl } from '@/lib/url';
import { APPLICATION_KIND_ICONS } from '@/lib/visual';
import { actionDueState } from './kanban';
import '@/assets/css/ApplicationCard.css';

interface ApplicationCardProps {
  application: Application;
  companyName: string | undefined;
  today: string;
  statusRef: Ref<HTMLSelectElement>;
  onMove: (status: ApplicationStatus) => void;
}

export default function ApplicationCard({ application, companyName, today, statusRef, onMove }: ApplicationCardProps) {
  const [target, setTarget] = useState<ApplicationStatus>(application.status);
  const dueState = actionDueState(application.next_action_on, today);
  const offerUrl = application.url ? safeHttpUrl(application.url) : undefined;
  return (
    <article className={`application-card card card--interactive tone-${application.status}`}>
      <div className="application-card__head">
        <CompanyAvatar name={companyName ?? application.title} size="sm" />
        <div className="application-card__identity">
          <h3 className="application-card__title clamp-2">
            <Link className="application-card__link card__link" href={`/candidatures/${application.id}`}>{application.title}</Link>
          </h3>
          {companyName && <p className="application-card__company truncate">{companyName}</p>}
        </div>
        {offerUrl && (
          <a
            className="application-card__offer card__action"
            href={offerUrl}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`Offre d’origine de ${application.title} (nouvel onglet)`}
          >
            <Icon name="ExternalLink" size="sm" />
          </a>
        )}
      </div>
      <div className="meta-list">
        <Badge tone="neutral" icon={APPLICATION_KIND_ICONS[application.kind]} compact label={APPLICATION_KIND_LABELS[application.kind]} />
        {dueState === 'overdue' && (
          <Badge tone="danger" icon="TriangleAlert">
            En retard
          </Badge>
        )}
        {dueState === 'today' && (
          <Badge tone="warning" icon="AlarmClock">
            À faire
          </Badge>
        )}
        {application.next_action_on && (
          <span className="meta">
            <Icon name="CalendarClock" size="sm" />
            <span className="sr-only">Prochaine action le </span>
            {formatDay(application.next_action_on)}
          </span>
        )}
      </div>
      {application.next_action && (
        <p className="meta application-card__next truncate">
          <span className="sr-only">Prochaine action : </span>
          {application.next_action}
        </p>
      )}
      <div className="application-card__move card__action">
        <select
          ref={statusRef}
          className="control"
          aria-label={`Nouveau statut de ${application.title}`}
          value={target}
          onChange={(event) => setTarget(APPLICATION_STATUSES.find((item) => item === event.target.value) ?? application.status)}
        >
          {APPLICATION_STATUSES.map((status) => (
            <option key={status} value={status}>
              {APPLICATION_STATUS_LABELS[status]}
            </option>
          ))}
        </select>
        <Button
          icon="MoveRight"
          iconOnly
          variant="secondary"
          aria-label={`Déplacer ${application.title}`}
          disabled={target === application.status}
          onClick={() => onMove(target)}
        />
      </div>
    </article>
  );
}

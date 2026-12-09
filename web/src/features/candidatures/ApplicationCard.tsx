import Link from 'next/link';
import { useState } from 'react';
import type { Ref } from 'react';
import Badge from '@/components/ui/Badge';
import Button from '@/components/ui/Button';
import type { Application, ApplicationStatus } from '@/lib/api/types';
import { formatDay } from '@/lib/format';
import { APPLICATION_KIND_LABELS, APPLICATION_STATUS_LABELS, APPLICATION_STATUSES } from '@/lib/labels';
import { isDue } from './kanban';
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
  const due = isDue(application.next_action_on, today);
  return (
    <article className="application-card">
      <h3 className="application-card__title">
        <Link className="application-card__link" href={`/candidatures/${application.id}`}>{application.title}</Link>
      </h3>
      <p className="application-card__meta">
        {[companyName, APPLICATION_KIND_LABELS[application.kind], application.applied_on && `Envoyée le ${formatDay(application.applied_on)}`]
          .filter(Boolean)
          .join(' · ')}
      </p>
      {(application.next_action || application.next_action_on) && (
        <p className="application-card__next">
          {due && <Badge tone="warning">À faire</Badge>}{' '}
          {[application.next_action, application.next_action_on && formatDay(application.next_action_on)].filter(Boolean).join(' · ')}
        </p>
      )}
      <div className="application-card__move">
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
        <Button aria-label={`Déplacer ${application.title}`} disabled={target === application.status} onClick={() => onMove(target)}>
          Déplacer
        </Button>
      </div>
    </article>
  );
}

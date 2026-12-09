import Badge from '@/components/ui/Badge';
import type { BadgeTone } from '@/components/ui/Badge';
import type { AgentRun, AgentRunStatus } from '@/lib/api/types';
import { formatDateTime, formatDuration } from '@/lib/format';
import { RUN_KIND_LABELS, RUN_STATUS_LABELS } from '@/lib/labels';
import { sourceSummaries } from './runs';
import '@/assets/css/RunCard.css';

const STATUS_TONES: Record<AgentRunStatus, BadgeTone> = { ok: 'success', partiel: 'warning', erreur: 'danger' };

export default function RunCard({ run }: { run: AgentRun }) {
  const sources = sourceSummaries(run.sources);
  const titleId = `run-${run.id}-title`;
  return (
    <article className="run-card" aria-labelledby={titleId}>
      <div className="run-card__head">
        <h2 id={titleId} className="run-card__title">
          Passage {RUN_KIND_LABELS[run.kind].toLowerCase()}
        </h2>
        {run.status ? <Badge tone={STATUS_TONES[run.status]}>{RUN_STATUS_LABELS[run.status]}</Badge> : <Badge tone="info">En cours</Badge>}
      </div>
      <dl className="run-card__details">
        <div>
          <dt className="run-card__label">Début</dt>
          <dd className="run-card__value">{formatDateTime(run.started_at)}</dd>
        </div>
        <div>
          <dt className="run-card__label">Fin</dt>
          <dd className="run-card__value">{run.finished_at ? formatDateTime(run.finished_at) : '—'}</dd>
        </div>
        <div>
          <dt className="run-card__label">Durée</dt>
          <dd className="run-card__value">{run.finished_at ? formatDuration(run.started_at, run.finished_at) : '—'}</dd>
        </div>
        <div>
          <dt className="run-card__label">Offres ajoutées</dt>
          <dd className="run-card__value">{run.offers_added}</dd>
        </div>
      </dl>
      {sources.length > 0 && (
        <ul className="run-card__sources" aria-label="Sources">
          {sources.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
      )}
      {run.summary && <p>{run.summary}</p>}
      {run.error && <p className="run-card__error">Erreur : {run.error}</p>}
    </article>
  );
}

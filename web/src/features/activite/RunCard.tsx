'use client';

import { useState } from 'react';
import Badge from '@/components/ui/Badge';
import Icon from '@/components/ui/Icon';
import type { AgentRun } from '@/lib/api/types';
import { formatDateTime, formatDuration, formatRelative } from '@/lib/format';
import { RUN_KIND_LABELS, RUN_STATUS_LABELS } from '@/lib/labels';
import { RUN_KIND_ICONS, RUN_STATUS_ICONS, RUN_STATUS_TONES } from '@/lib/visual';
import { sourceBars } from './runs';
import SourceBars from './SourceBars';
import '@/assets/css/RunCard.css';

const LONG_SUMMARY = 140;

function RunSummary({ id, text }: { id: string; text: string }) {
  const [expanded, setExpanded] = useState(false);
  const isLong = text.length > LONG_SUMMARY;
  return (
    <div className="run-card__summary">
      <p id={id} className={expanded ? 'run-card__summary-text' : 'run-card__summary-text clamp-2'}>
        {text}
      </p>
      {isLong && (
        <button type="button" className="run-card__more" aria-expanded={expanded} aria-controls={id} onClick={() => setExpanded(!expanded)}>
          {expanded ? 'Réduire' : 'Voir plus'}
        </button>
      )}
    </div>
  );
}

export default function RunCard({ run }: { run: AgentRun }) {
  const bars = sourceBars(run.sources);
  const titleId = `run-${run.id}-title`;
  return (
    <article className="run-card" aria-labelledby={titleId}>
      <header className="run-card__head">
        <span className={`icon-pill tone-${run.status ? RUN_STATUS_TONES[run.status] : 'info'}`}>
          <Icon name={RUN_KIND_ICONS[run.kind]} />
        </span>
        <div className="run-card__heading">
          <h2 id={titleId} className="run-card__title">
            {RUN_KIND_LABELS[run.kind]}
          </h2>
          <time className="run-card__date" dateTime={run.started_at} title={formatDateTime(run.started_at)}>
            {formatRelative(run.started_at)}
          </time>
        </div>
        {run.status ? (
          <Badge tone={RUN_STATUS_TONES[run.status]} icon={RUN_STATUS_ICONS[run.status]}>
            {RUN_STATUS_LABELS[run.status]}
          </Badge>
        ) : (
          <Badge tone="info" icon="LoaderCircle">
            En cours
          </Badge>
        )}
      </header>
      <div className="run-card__figures">
        <p className="run-card__added">
          <Icon name="Sparkles" />
          <span className="run-card__added-value">{run.offers_added}</span>
          <span className="run-card__added-label">{run.offers_added > 1 ? 'offres ajoutées' : 'offre ajoutée'}</span>
        </p>
        <p className="run-card__duration">
          <Icon name="Timer" size="sm" />
          <span className="sr-only">Durée</span>
          {run.finished_at ? formatDuration(run.started_at, run.finished_at) : '—'}
        </p>
      </div>
      {bars.length > 0 && <SourceBars bars={bars} />}
      {run.summary && <RunSummary id={`run-${run.id}-summary`} text={run.summary} />}
      {run.error && (
        <details className="run-card__error tone-danger">
          <summary className="run-card__error-toggle">
            <Icon name="CircleAlert" />
            Voir l’erreur
          </summary>
          <p className="run-card__error-text">{run.error}</p>
        </details>
      )}
    </article>
  );
}

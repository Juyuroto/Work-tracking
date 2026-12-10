import Badge from '@/components/ui/Badge';
import Icon from '@/components/ui/Icon';
import RunRequestButton from '@/features/activite/RunRequestButton';
import type { AgentRun } from '@/lib/api/types';
import { formatDateTime } from '@/lib/format';
import { RUN_KIND_LABELS, RUN_STATUS_LABELS } from '@/lib/labels';
import { RUN_KIND_ICONS, RUN_STATUS_ICONS, RUN_STATUS_TONES } from '@/lib/visual';
import { runSummary } from './summary';
import '@/assets/css/TodayRun.css';

export default function TodayRun({ run }: { run: AgentRun }) {
  return (
    <div className="today-run">
      <div className="today-run__head">
        <span className="today-run__kind">
          <Icon name={RUN_KIND_ICONS[run.kind]} />
          {RUN_KIND_LABELS[run.kind]}
        </span>
        {run.status ? (
          <Badge tone={RUN_STATUS_TONES[run.status]} icon={RUN_STATUS_ICONS[run.status]}>
            {RUN_STATUS_LABELS[run.status]}
          </Badge>
        ) : (
          <Badge tone="info" icon="LoaderCircle">
            En cours
          </Badge>
        )}
      </div>
      <p className="today-run__date">
        <Icon name="Clock" size="sm" />
        {formatDateTime(run.started_at)}
      </p>
      <p className="today-run__added">
        <Icon name="Sparkles" size="sm" />
        {runSummary(run)}
      </p>
      {run.error && (
        <p className="today-run__error">
          <Icon name="CircleAlert" size="sm" />
          Erreur : {run.error}
        </p>
      )}
      <RunRequestButton compact />
    </div>
  );
}

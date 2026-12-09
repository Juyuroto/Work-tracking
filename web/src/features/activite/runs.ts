import type { AgentRun } from '@/lib/api/types.ts';

export function sourceSummaries(sources: AgentRun['sources']): string[] {
  return Object.entries(sources ?? {})
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([name, stats]) => `${name} : ${stats.seen} vue${stats.seen > 1 ? 's' : ''}, ${stats.added} ajoutée${stats.added > 1 ? 's' : ''}`);
}

export interface RunStats {
  count: number;
  added: number;
  successRate: number | null;
  last: AgentRun | null;
}

export function runStats(runs: AgentRun[]): RunStats {
  const finished = runs.filter((run) => run.status);
  const succeeded = finished.filter((run) => run.status === 'ok').length;
  return {
    count: runs.length,
    added: runs.reduce((total, run) => total + run.offers_added, 0),
    successRate: finished.length > 0 ? Math.round((succeeded / finished.length) * 100) : null,
    last: runs.reduce<AgentRun | null>((latest, run) => (!latest || run.started_at > latest.started_at ? run : latest), null),
  };
}

export interface SourceBar {
  name: string;
  seen: number;
  added: number;
  seenPct: number;
  addedPct: number;
  text: string;
}

export function sourceBars(sources: AgentRun['sources']): SourceBar[] {
  const entries = Object.entries(sources ?? {}).sort(([a], [b]) => a.localeCompare(b));
  const max = Math.max(1, ...entries.map(([, stats]) => stats.seen));
  return entries.map(([name, stats]) => ({
    name,
    seen: stats.seen,
    added: stats.added,
    seenPct: Math.round((stats.seen / max) * 100),
    addedPct: Math.min(100, Math.round((stats.added / max) * 100)),
    text: `${stats.seen} vue${stats.seen > 1 ? 's' : ''}, ${stats.added} ajoutée${stats.added > 1 ? 's' : ''}`,
  }));
}

const relativeFormat = new Intl.RelativeTimeFormat('fr', { numeric: 'auto' });

export function relativeTime(iso: string, now: Date = new Date()): string {
  const seconds = Math.round((new Date(iso).getTime() - now.getTime()) / 1000);
  const abs = Math.abs(seconds);
  if (abs < 60) return 'à l’instant';
  if (abs < 3600) return relativeFormat.format(Math.round(seconds / 60), 'minute');
  if (abs < 86400) return relativeFormat.format(Math.round(seconds / 3600), 'hour');
  return relativeFormat.format(Math.round(seconds / 86400), 'day');
}

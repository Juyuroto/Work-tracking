import type { AgentRun } from '@/lib/api/types.ts';

export function sourceSummaries(sources: AgentRun['sources']): string[] {
  return Object.entries(sources ?? {})
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([name, stats]) => `${name} : ${stats.seen} vue${stats.seen > 1 ? 's' : ''}, ${stats.added} ajoutée${stats.added > 1 ? 's' : ''}`);
}

import { APPLICATION_STATUSES } from '../../lib/labels.ts';
import type { AgentRun, ApplicationStatus } from '@/lib/api/types.ts';

export interface StatusCount {
  status: ApplicationStatus;
  count: number;
}

export function statusCounts(byStatus: Record<string, number>): StatusCount[] {
  return APPLICATION_STATUSES.map((status) => ({ status, count: byStatus[status] ?? 0 }));
}

export function totalCount(counts: StatusCount[]): number {
  return counts.reduce((sum, item) => sum + item.count, 0);
}

export function hasNothingToDo(newOffers: number, dueFollowups: number, toApply: number): boolean {
  return newOffers === 0 && dueFollowups === 0 && toApply === 0;
}

export function runSummary(run: AgentRun): string {
  const added = `${run.offers_added} offre${run.offers_added > 1 ? 's' : ''} ajoutée${run.offers_added > 1 ? 's' : ''}`;
  return run.finished_at ? added : `En cours, ${added}`;
}

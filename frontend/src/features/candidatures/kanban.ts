import { APPLICATION_STATUSES } from '../../lib/labels.ts';
import type { Application, ApplicationStatus } from '@/lib/api/types.ts';

export type Columns = Record<ApplicationStatus, Application[]>;

export function groupByStatus(applications: Application[]): Columns {
  const columns = Object.fromEntries(APPLICATION_STATUSES.map((status) => [status, [] as Application[]])) as Columns;
  const newestFirst = [...applications].sort((a, b) => b.updated_at.localeCompare(a.updated_at) || b.id - a.id);
  for (const application of newestFirst) columns[application.status].push(application);
  return columns;
}

export function applyStatus(applications: Application[], id: number, status: ApplicationStatus): Application[] {
  return applications.map((application) => (application.id === id ? { ...application, status } : application));
}

export function revertStatus(
  applications: Application[],
  id: number,
  failed: ApplicationStatus,
  previous: ApplicationStatus,
): Application[] {
  return applications.map((application) =>
    application.id === id && application.status === failed ? { ...application, status: previous } : application,
  );
}

export function isDue(nextActionOn: string | undefined, today: string): boolean {
  return actionDueState(nextActionOn, today) !== null;
}

export function actionDueState(nextActionOn: string | undefined, today: string): 'overdue' | 'today' | null {
  if (nextActionOn === undefined) return null;
  if (nextActionOn < today) return 'overdue';
  return nextActionOn === today ? 'today' : null;
}

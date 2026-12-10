export type RunRequestState = 'idle' | 'pending' | 'running' | 'stale';

interface RequestLike {
  requested_at: string;
  claimed_at: string | null;
}

interface RunLike {
  started_at: string;
  status?: string;
}

const CLAIM_GRACE_MS = 3 * 60_000;
const PENDING_MAX_MS = 10 * 60_000;
const RUN_MAX_MS = 50 * 60_000;

export function runRequestState(request: RequestLike | null | undefined, run: RunLike | null | undefined, now: number): RunRequestState {
  if (!request) return 'idle';
  if (request.claimed_at === null) return now - Date.parse(request.requested_at) > PENDING_MAX_MS ? 'stale' : 'pending';
  if (run && Date.parse(run.started_at) >= Date.parse(request.requested_at)) {
    return run.status === undefined && now - Date.parse(run.started_at) <= RUN_MAX_MS ? 'running' : 'idle';
  }
  return now - Date.parse(request.claimed_at) < CLAIM_GRACE_MS ? 'running' : 'idle';
}

'use client';

import Button from '@/components/ui/Button';
import LiveRegion from '@/components/ui/LiveRegion';
import Notice from '@/components/ui/Notice';
import { errorMessage } from '@/lib/api/errors';
import { useRequestRun, useRunRequestStatus } from './hooks';
import '@/assets/css/RunRequestButton.css';

const STATUS_TEXT = {
  idle: '',
  pending: 'Recherche demandée : l’agent démarre dans 2 minutes au plus.',
  running: 'Recherche en cours…',
  stale: 'Demande en attente depuis plus de 10 minutes : vérifie que le timer stage-hunt-poll tourne sur le VPS.',
};

export default function RunRequestButton({ compact = false }: { compact?: boolean }) {
  const request = useRunRequestStatus();
  const mutation = useRequestRun();
  const { state } = request;
  const error = mutation.error ?? request.error;
  return (
    <div className={compact ? 'run-request run-request--compact' : 'run-request'}>
      <LiveRegion className="run-request__status">{STATUS_TEXT[state]}</LiveRegion>
      <Button
        icon="Search"
        pending={mutation.isPending}
        disabled={(state !== 'idle' && state !== 'stale') || request.isPending}
        onClick={() => mutation.mutate()}
      >
        Lancer une recherche
      </Button>
      {error ? <Notice tone="danger">{errorMessage(error)}</Notice> : null}
    </div>
  );
}

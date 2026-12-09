import type { ReactNode } from 'react';
import { errorMessage } from '@/lib/api/errors';
import Button from './Button';
import LiveRegion from './LiveRegion';
import Notice from './Notice';

interface QueryStateProps {
  isPending: boolean;
  error: unknown;
  onRetry: () => void;
  children: ReactNode;
}

export default function QueryState({ isPending, error, onRetry, children }: QueryStateProps) {
  if (error) {
    return (
      <Notice tone="danger">
        <p>{errorMessage(error)}</p>
        <div>
          <Button onClick={onRetry}>Réessayer</Button>
        </div>
      </Notice>
    );
  }
  return (
    <>
      <LiveRegion>{isPending ? 'Chargement…' : null}</LiveRegion>
      {!isPending && children}
    </>
  );
}

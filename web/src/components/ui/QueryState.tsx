import type { ReactNode } from 'react';
import { errorMessage, isNotFound } from '@/lib/api/errors';
import Button from './Button';
import LiveRegion from './LiveRegion';
import Notice from './Notice';

interface QueryStateProps {
  isPending: boolean;
  error: unknown;
  onRetry: () => void;
  notFound?: ReactNode;
  children: ReactNode;
}

export default function QueryState({ isPending, error, onRetry, notFound, children }: QueryStateProps) {
  if (notFound && isNotFound(error)) return notFound;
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

import type { ReactNode } from 'react';
import { errorMessage, isNotFound } from '@/lib/api/errors';
import Button from './Button';
import LiveRegion from './LiveRegion';
import Notice from './Notice';
import Skeleton from './Skeleton';

interface QueryStateProps {
  isPending: boolean;
  error: unknown;
  onRetry: () => void;
  notFound?: ReactNode;
  skeleton?: ReactNode;
  children: ReactNode;
}

export default function QueryState({ isPending, error, onRetry, notFound, skeleton, children }: QueryStateProps) {
  if (notFound && isNotFound(error)) return notFound;
  if (error) {
    return (
      <Notice tone="danger">
        <p>{errorMessage(error)}</p>
        <div>
          <Button icon="RotateCw" onClick={onRetry}>Réessayer</Button>
        </div>
      </Notice>
    );
  }
  return (
    <>
      <LiveRegion>{isPending ? 'Chargement…' : null}</LiveRegion>
      {isPending && (skeleton ?? <div className="grid-cards" aria-hidden="true"><Skeleton shape="card" count={3} /></div>)}
      {!isPending && children}
    </>
  );
}

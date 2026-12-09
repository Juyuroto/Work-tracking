'use client';

import Button from '@/components/ui/Button';
import Notice from '@/components/ui/Notice';

export default function AppError({ reset }: { error: Error; reset: () => void }) {
  return (
    <Notice tone="danger">
      <h1>Une erreur est survenue</h1>
      <div>
        <Button onClick={reset}>Réessayer</Button>
      </div>
    </Notice>
  );
}

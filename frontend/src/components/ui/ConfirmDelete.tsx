'use client';

import { useId, useRef, useState } from 'react';
import { errorMessage } from '@/lib/api/errors';
import Button from './Button';
import Icon from './Icon';
import Notice from './Notice';
import '@/assets/css/ConfirmDelete.css';

interface ConfirmDeleteProps {
  label: string;
  ariaLabel?: string;
  warning: string;
  confirmLabel?: string;
  pendingLabel?: string;
  isPending: boolean;
  error: unknown;
  onConfirm: () => void;
}

export default function ConfirmDelete({ label, ariaLabel, warning, confirmLabel = 'Confirmer la suppression', pendingLabel = 'Suppression…', isPending, error, onConfirm }: ConfirmDeleteProps) {
  const [isAsking, setIsAsking] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const confirmButton = useRef<HTMLButtonElement>(null);
  const warningId = useId();

  function handleAsk() {
    setIsAsking(true);
    requestAnimationFrame(() => confirmButton.current?.focus());
  }

  function handleCancel() {
    setIsAsking(false);
    requestAnimationFrame(() => trigger.current?.focus());
  }

  return (
    <div className="confirm-delete">
      {!isAsking && (
        <Button ref={trigger} variant="danger" icon="Trash2" aria-label={ariaLabel} onClick={handleAsk}>
          {label}
        </Button>
      )}
      {isAsking && (
        <div className="confirm-delete__panel" role="group" aria-labelledby={warningId}>
          <p className="confirm-delete__warning" id={warningId}>
            <Icon name="Trash2" />
            <span>{warning}</span>
          </p>
          <div className="confirm-delete__actions">
            <Button ref={confirmButton} variant="danger-solid" onClick={onConfirm} pending={isPending} pendingLabel={pendingLabel}>
              {confirmLabel}
            </Button>
            <Button onClick={handleCancel} disabled={isPending}>
              Annuler
            </Button>
          </div>
        </div>
      )}
      {error ? <Notice tone="danger">{errorMessage(error)}</Notice> : null}
    </div>
  );
}

import { errorMessage } from '@/lib/api/errors';
import type { FieldErrors } from '@/lib/api/errors';
import LiveRegion from './LiveRegion';
import Notice from './Notice';

interface FormFeedbackProps {
  errors: FieldErrors;
  unplaced: string[];
  error: unknown;
  isSaved: boolean;
  savedMessage: string;
}

export default function FormFeedback({ errors, unplaced, error, isSaved, savedMessage }: FormFeedbackProps) {
  const hasFieldErrors = Object.keys(errors).length > 0;
  return (
    <>
      {hasFieldErrors && (
        <Notice tone="danger">
          <p>Corrigez les champs signalés.</p>
          {unplaced.length > 0 && (
            <ul>
              {unplaced.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          )}
        </Notice>
      )}
      {Boolean(error) && !hasFieldErrors && <Notice tone="danger">{errorMessage(error)}</Notice>}
      <LiveRegion>{isSaved && <Notice tone="success">{savedMessage}</Notice>}</LiveRegion>
    </>
  );
}

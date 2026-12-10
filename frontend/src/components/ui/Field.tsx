import { useId } from 'react';
import type { ReactNode } from 'react';
import type { IconName } from '@/lib/icons.ts';
import Icon from './Icon';
import '@/assets/css/Field.css';

interface ControlProps {
  id: string;
  'aria-describedby': string | undefined;
  'aria-invalid': true | undefined;
}

interface FieldProps {
  label: string;
  error?: string | undefined;
  hint?: string;
  icon?: IconName;
  trailing?: ReactNode;
  children: (props: ControlProps) => ReactNode;
}

export default function Field({ label, error, hint, icon, trailing, children }: FieldProps) {
  const id = useId();
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  const describedBy = [hint && hintId, error && errorId].filter(Boolean).join(' ') || undefined;
  const controlClasses = ['field__control', icon && 'field__control--icon', trailing && 'field__control--trailing'].filter(Boolean).join(' ');
  return (
    <div className="field">
      <label className="field__label" htmlFor={id}>
        {label}
      </label>
      {hint && (
        <p className="field__hint" id={hintId}>
          {hint}
        </p>
      )}
      <div className={controlClasses}>
        {icon && (
          <span className="field__icon">
            <Icon name={icon} />
          </span>
        )}
        {children({ id, 'aria-describedby': describedBy, 'aria-invalid': error ? true : undefined })}
        {trailing && <span className="field__trailing">{trailing}</span>}
      </div>
      {error && (
        <p className="field__error" id={errorId} role="alert">
          <Icon name="CircleAlert" size="sm" />
          <span>{error}</span>
        </p>
      )}
    </div>
  );
}

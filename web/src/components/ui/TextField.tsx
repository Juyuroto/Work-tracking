import type { HTMLInputAutoCompleteAttribute } from 'react';
import Field from './Field';

interface TextFieldProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  error?: string | undefined;
  hint?: string;
  type?: 'text' | 'email' | 'url' | 'tel' | 'date';
  multiline?: boolean;
  required?: boolean;
  autoComplete?: HTMLInputAutoCompleteAttribute;
}

export default function TextField({
  label,
  value,
  onChange,
  error,
  hint,
  type = 'text',
  multiline = false,
  required = false,
  autoComplete = 'off',
}: TextFieldProps) {
  return (
    <Field label={required ? `${label} (obligatoire)` : label} error={error} hint={hint}>
      {(props) =>
        multiline ? (
          <textarea
            {...props}
            className="control control--multiline"
            rows={5}
            required={required}
            value={value}
            onChange={(event) => onChange(event.target.value)}
          />
        ) : (
          <input
            {...props}
            className="control"
            type={type}
            autoComplete={autoComplete}
            required={required}
            value={value}
            onChange={(event) => onChange(event.target.value)}
          />
        )
      }
    </Field>
  );
}

import type { IconName } from '@/lib/icons.ts';
import Field from './Field';

export interface SelectOption {
  value: string | number;
  label: string;
}

interface SelectFieldProps {
  label: string;
  value: string;
  options: SelectOption[];
  onChange: (value: string) => void;
  error?: string | undefined;
  placeholder?: string;
  required?: boolean;
  disabled?: boolean;
  icon?: IconName;
}

export default function SelectField({ label, value, options, onChange, error, placeholder, required = false, disabled, icon }: SelectFieldProps) {
  return (
    <Field label={required ? `${label} (obligatoire)` : label} error={error} icon={icon}>
      {(props) => (
        <select {...props} className="control" value={value} required={required} disabled={disabled} onChange={(event) => onChange(event.target.value)}>
          {placeholder !== undefined && <option value="">{placeholder}</option>}
          {options.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      )}
    </Field>
  );
}

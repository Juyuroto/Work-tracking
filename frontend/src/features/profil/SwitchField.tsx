import type { InputHTMLAttributes } from 'react';
import Icon from '@/components/ui/Icon';
import '@/assets/css/SwitchField.css';

type SwitchFieldProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'type' | 'role'> & {
  label: string;
  checked: boolean;
};

export default function SwitchField({ label, checked, ...rest }: SwitchFieldProps) {
  return (
    <label className="switch">
      <input {...rest} className="switch__input" type="checkbox" role="switch" checked={checked} />
      <span className="switch__track" aria-hidden="true">
        <span className="switch__knob">
          <Icon name={checked ? 'House' : 'Building'} size="sm" />
        </span>
      </span>
      <span className="switch__text">{label}</span>
      <span className="switch__state" aria-hidden="true">{checked ? 'Oui' : 'Non'}</span>
    </label>
  );
}

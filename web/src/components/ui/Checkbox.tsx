import type { InputHTMLAttributes } from 'react';
import '@/assets/css/Checkbox.css';

type CheckboxProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> & { label: string };

export default function Checkbox({ label, ...rest }: CheckboxProps) {
  return (
    <label className="checkbox">
      <input {...rest} className="checkbox__input" type="checkbox" />
      <span>{label}</span>
    </label>
  );
}

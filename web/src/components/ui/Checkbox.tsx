import type { InputHTMLAttributes } from 'react';
import Icon from './Icon';
import '@/assets/css/Checkbox.css';

type CheckboxProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> & { label: string };

export default function Checkbox({ label, ...rest }: CheckboxProps) {
  return (
    <label className="checkbox">
      <span className="checkbox__box">
        <input {...rest} className="checkbox__input" type="checkbox" />
        <Icon name="Check" size="sm" className="checkbox__mark" />
      </span>
      <span>{label}</span>
    </label>
  );
}

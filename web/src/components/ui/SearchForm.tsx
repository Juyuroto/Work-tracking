'use client';

import type { FormEvent, ReactNode } from 'react';
import Button from './Button';
import Field from './Field';
import '@/assets/css/SearchForm.css';

interface SearchFormProps {
  label: string;
  defaultValue: string;
  onSearch: (q: string) => void;
  children?: ReactNode;
}

export default function SearchForm({ label, defaultValue, onSearch, children }: SearchFormProps) {
  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    onSearch(String(new FormData(event.currentTarget).get('q') ?? '').trim());
  }

  return (
    <form className="search-form" onSubmit={handleSubmit} role="search" aria-label={label}>
      <Field label="Recherche" icon="Search">
        {(props) => <input {...props} className="control" type="search" name="q" defaultValue={defaultValue} autoComplete="off" />}
      </Field>
      {children}
      <div className="search-form__submit">
        <Button type="submit" variant="primary" icon="Search">
          Rechercher
        </Button>
      </div>
    </form>
  );
}

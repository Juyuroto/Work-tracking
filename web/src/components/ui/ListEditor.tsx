'use client';

import { useEffect, useId, useRef } from 'react';
import type { FieldErrors } from '@/lib/api/errors';
import Button from './Button';
import '@/assets/css/ListEditor.css';

interface ListEditorProps {
  label: string;
  itemLabel: string;
  path: string;
  items: string[];
  errors: FieldErrors;
  onChange: (items: string[]) => void;
}

type FocusTarget = number | 'add';

export default function ListEditor({ label, itemLabel, path, items, errors, onChange }: ListEditorProps) {
  const inputs = useRef<(HTMLInputElement | null)[]>([]);
  const addButton = useRef<HTMLButtonElement>(null);
  const pendingFocus = useRef<FocusTarget | null>(null);
  const listErrorId = useId();

  useEffect(() => {
    const target = pendingFocus.current;
    if (target === null) return;
    pendingFocus.current = null;
    if (target === 'add') addButton.current?.focus();
    else inputs.current[target]?.focus();
  });

  function handleAdd() {
    pendingFocus.current = items.length;
    onChange([...items, '']);
  }

  function handleRemove(index: number) {
    pendingFocus.current = items.length > 1 ? Math.min(index, items.length - 2) : 'add';
    onChange(items.filter((_, i) => i !== index));
  }

  const listError = errors[path];

  return (
    <fieldset className="list-editor" aria-describedby={listError ? listErrorId : undefined}>
      <legend className="list-editor__legend">{label}</legend>
      {listError && (
        <p className="list-editor__error" id={listErrorId}>
          {listError}
        </p>
      )}
      {items.length === 0 && <p className="list-editor__empty">Aucun élément.</p>}
      <ul className="list-editor__items">
        {items.map((item, index) => {
          const itemError = errors[`${path}.${index}`];
          const errorId = `${listErrorId}-${index}`;
          return (
            <li className="list-editor__item" key={index}>
              <input
                ref={(element) => {
                  inputs.current[index] = element;
                }}
                className="control list-editor__input"
                value={item}
                aria-label={`${itemLabel} ${index + 1}`}
                aria-invalid={itemError ? true : undefined}
                aria-describedby={itemError ? errorId : undefined}
                onChange={(event) => onChange(items.map((current, i) => (i === index ? event.target.value : current)))}
              />
              <Button icon="X" iconOnly variant="ghost" aria-label={`Retirer ${itemLabel} ${index + 1}`} onClick={() => handleRemove(index)} />
              {itemError && (
                <p className="list-editor__error" id={errorId}>
                  {itemError}
                </p>
              )}
            </li>
          );
        })}
      </ul>
      <div>
        <Button ref={addButton} icon="Plus" onClick={handleAdd}>
          Ajouter
        </Button>
      </div>
    </fieldset>
  );
}

import { useEffect, useId, useRef } from 'react';
import Button from '@/components/ui/Button';
import Field from '@/components/ui/Field';
import type { FieldErrors } from '@/lib/api/errors';
import { OFFER_KIND_LABELS } from '@/lib/labels';
import { EMPTY_PERIOD } from './form';
import type { PeriodForm } from './form';
import '@/assets/css/PeriodEditor.css';

interface PeriodEditorProps {
  periods: PeriodForm[];
  errors: FieldErrors;
  onChange: (periods: PeriodForm[]) => void;
}

export default function PeriodEditor({ periods, errors, onChange }: PeriodEditorProps) {
  const addButton = useRef<HTMLButtonElement>(null);
  const shouldFocusAdd = useRef(false);
  const baseId = useId();

  useEffect(() => {
    if (shouldFocusAdd.current) {
      shouldFocusAdd.current = false;
      addButton.current?.focus();
    }
  });

  function handleRemove(index: number) {
    shouldFocusAdd.current = true;
    onChange(periods.filter((_, i) => i !== index));
  }

  function update(index: number, patch: Partial<PeriodForm>) {
    onChange(periods.map((period, i) => (i === index ? { ...period, ...patch } : period)));
  }

  return (
    <fieldset className="period-editor" aria-describedby={errors.recherche ? `${baseId}-error` : undefined}>
      <legend className="period-editor__legend">Périodes recherchées</legend>
      {errors.recherche && (
        <p className="period-editor__error" id={`${baseId}-error`}>
          {errors.recherche}
        </p>
      )}
      {periods.length === 0 && <p className="period-editor__empty">Aucune période.</p>}
      <ul className="period-editor__items">
        {periods.map((period, index) => (
          <li className="period-editor__item" key={index} role="group" aria-labelledby={`${baseId}-${index}`}>
            <p className="period-editor__title" id={`${baseId}-${index}`}>
              Période {index + 1}
            </p>
            <div className="period-editor__fields">
              <Field label="Type" error={errors[`recherche.${index}.type`]}>
                {(props) => (
                  <select
                    {...props}
                    className="control"
                    value={period.type}
                    onChange={(event) => update(index, { type: event.target.value === 'alternance' ? 'alternance' : 'stage' })}
                  >
                    {Object.entries(OFFER_KIND_LABELS).map(([value, label]) => (
                      <option key={value} value={value}>
                        {label}
                      </option>
                    ))}
                  </select>
                )}
              </Field>
              <Field label="Début" hint="Format AAAA-MM" error={errors[`recherche.${index}.debut`]}>
                {(props) => (
                  <input
                    {...props}
                    className="control"
                    type="month"
                    pattern="\d{4}-(0[1-9]|1[0-2])"
                    placeholder="AAAA-MM"
                    value={period.debut}
                    onChange={(event) => update(index, { debut: event.target.value })}
                  />
                )}
              </Field>
              <Field label="Fin (facultative)" hint="Format AAAA-MM" error={errors[`recherche.${index}.fin`]}>
                {(props) => (
                  <input
                    {...props}
                    className="control"
                    type="month"
                    pattern="\d{4}-(0[1-9]|1[0-2])"
                    placeholder="AAAA-MM"
                    value={period.fin}
                    onChange={(event) => update(index, { fin: event.target.value })}
                  />
                )}
              </Field>
              <Field label="Commentaire" error={errors[`recherche.${index}.commentaire`]}>
                {(props) => (
                  <input
                    {...props}
                    className="control"
                    value={period.commentaire}
                    onChange={(event) => update(index, { commentaire: event.target.value })}
                  />
                )}
              </Field>
            </div>
            <div>
              <Button aria-label={`Retirer la période ${index + 1}`} onClick={() => handleRemove(index)}>
                Retirer
              </Button>
            </div>
          </li>
        ))}
      </ul>
      <div>
        <Button ref={addButton} onClick={() => onChange([...periods, { ...EMPTY_PERIOD }])}>Ajouter une période</Button>
      </div>
    </fieldset>
  );
}

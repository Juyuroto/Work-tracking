import { useEffect, useId, useRef } from 'react';
import Button from '@/components/ui/Button';
import Field from '@/components/ui/Field';
import Icon from '@/components/ui/Icon';
import type { FieldErrors } from '@/lib/api/errors';
import { OFFER_KIND_LABELS } from '@/lib/labels';
import { OFFER_KIND_ICONS } from '@/lib/visual.ts';
import { EMPTY_PERIOD } from './form';
import type { PeriodForm } from './form';
import { MAX_TIMELINE_CELLS, monthSpan, periodLabel } from './timeline';
import '@/assets/css/PeriodEditor.css';

interface PeriodEditorProps {
  periods: PeriodForm[];
  errors: FieldErrors;
  onChange: (periods: PeriodForm[]) => void;
}

function Timeline({ period }: { period: PeriodForm }) {
  const span = monthSpan(period.debut, period.fin);
  const cells = Math.min(span ?? 1, MAX_TIMELINE_CELLS);
  return (
    <p className="period-editor__timeline">
      <span className="period-editor__cells" aria-hidden="true">
        {Array.from({ length: cells }, (_, cell) => (
          <span className="period-editor__cell" key={cell} />
        ))}
        {span === null && period.debut.trim() !== '' && <Icon name="MoveRight" size="sm" />}
        {span !== null && span > MAX_TIMELINE_CELLS && <Icon name="Plus" size="sm" />}
      </span>
      <span className="period-editor__range">{periodLabel(period.debut, period.fin)}</span>
    </p>
  );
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
      <legend className="sr-only">Périodes recherchées</legend>
      {errors.recherche && (
        <p className="period-editor__error" id={`${baseId}-error`}>
          {errors.recherche}
        </p>
      )}
      {periods.length === 0 && <p className="period-editor__empty">Aucune période.</p>}
      <ul className="grid-cards period-editor__items">
        {periods.map((period, index) => (
          <li className="period-editor__item" key={index} role="group" aria-labelledby={`${baseId}-${index}`}>
            <div className="period-editor__head">
              <span className={`icon-pill icon-pill--sm tone-${period.type === 'alternance' ? 'accent' : 'info'}`}>
                <Icon name={OFFER_KIND_ICONS[period.type]} size="sm" />
              </span>
              <p className="period-editor__title" id={`${baseId}-${index}`}>
                {OFFER_KIND_LABELS[period.type]} · Période {index + 1}
              </p>
              <Button icon="Trash2" iconOnly variant="ghost" aria-label={`Retirer la période ${index + 1}`} onClick={() => handleRemove(index)} />
            </div>
            <Timeline period={period} />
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
          </li>
        ))}
      </ul>
      <div>
        <Button ref={addButton} icon="Plus" onClick={() => onChange([...periods, { ...EMPTY_PERIOD }])}>Ajouter une période</Button>
      </div>
    </fieldset>
  );
}

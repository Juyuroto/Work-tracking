'use client';

import type { FormEvent } from 'react';
import Button from '@/components/ui/Button';
import Field from '@/components/ui/Field';
import Icon from '@/components/ui/Icon';
import type { IconName } from '@/lib/icons.ts';
import { OFFER_KIND_LABELS, OFFER_STATUS_LABELS } from '@/lib/labels';
import { filtersFromForm, MIN_SCORE_CHOICES } from './filters';
import type { OfferFilters as Filters } from './filters';
import '@/assets/css/OfferFilters.css';

const SORT_CHOICES: { value: Filters['sort']; label: string; icon: IconName }[] = [
  { value: 'score', label: 'Meilleur score', icon: 'Star' },
  { value: 'recent', label: 'Plus récentes', icon: 'Clock' },
];

interface OfferFiltersProps {
  filters: Filters;
  onChange: (filters: Filters) => void;
}

export default function OfferFilters({ filters, onChange }: OfferFiltersProps) {
  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    onChange(filtersFromForm(new FormData(event.currentTarget)));
  }

  return (
    <form className="offer-filters" onSubmit={handleSubmit} role="search" aria-label="Filtrer les offres">
      <Field label="Recherche" icon="Search">
        {(props) => (
          <input {...props} className="control" type="search" name="q" defaultValue={filters.q} placeholder="Titre ou entreprise" />
        )}
      </Field>
      <Field label="Statut" icon="Sparkles">
        {(props) => (
          <select {...props} className="control" name="status" defaultValue={filters.status}>
            <option value="">Tous</option>
            {Object.entries(OFFER_STATUS_LABELS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        )}
      </Field>
      <Field label="Type" icon="GraduationCap">
        {(props) => (
          <select {...props} className="control" name="kind" defaultValue={filters.kind}>
            <option value="">Tous</option>
            {Object.entries(OFFER_KIND_LABELS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        )}
      </Field>
      <Field label="Score minimum" icon="Star">
        {(props) => (
          <select {...props} className="control" name="min_score" defaultValue={String(filters.minScore)}>
            {MIN_SCORE_CHOICES.map((score) => (
              <option key={score} value={score}>
                {score === 0 ? 'Aucun' : `${score} et plus`}
              </option>
            ))}
          </select>
        )}
      </Field>
      <fieldset className="offer-filters__sort">
        <legend className="offer-filters__legend">Tri</legend>
        <div className="offer-filters__segments">
          {SORT_CHOICES.map(({ value, label, icon }) => (
            <label className="offer-filters__segment" key={value}>
              <input className="offer-filters__radio" type="radio" name="sort" value={value} defaultChecked={filters.sort === value} />
              <span className="offer-filters__segment-face">
                <Icon name={icon} size="sm" />
                {label}
              </span>
            </label>
          ))}
        </div>
      </fieldset>
      <div className="offer-filters__submit">
        <Button type="submit" variant="primary" icon="Search">
          Rechercher
        </Button>
      </div>
    </form>
  );
}

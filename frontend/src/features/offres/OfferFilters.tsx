'use client';

import { useEffect, useRef } from 'react';
import type { FormEvent } from 'react';
import Button from '@/components/ui/Button';
import Field from '@/components/ui/Field';
import Icon from '@/components/ui/Icon';
import type { IconName } from '@/lib/icons.ts';
import { OFFER_KIND_LABELS, OFFER_STATUS_LABELS } from '@/lib/labels';
import { activeFilterCount, filtersFromForm, MIN_SCORE_CHOICES } from './filters';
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
  const form = useRef<HTMLFormElement>(null);

  useEffect(() => {
    form.current?.reset();
  }, [filters]);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    onChange(filtersFromForm(new FormData(event.currentTarget)));
  }

  const active = activeFilterCount(filters);

  return (
    <details className="offer-filters-wrap">
      <summary className="offer-filters-wrap__summary">
        <Icon name="SlidersHorizontal" size="sm" />
        Filtres
        {active > 0 && (
          <span className="offer-filters-wrap__count">
            {active}
            <span className="sr-only"> actif{active > 1 ? 's' : ''}</span>
          </span>
        )}
        <Icon name="ChevronDown" size="sm" className="offer-filters-wrap__chevron" />
      </summary>
    <form ref={form} className="offer-filters" onSubmit={handleSubmit} role="search" aria-label="Filtrer les offres">
      <Field label="Recherche" icon="Search">
        {(props) => (
          <input {...props} className="control" type="search" name="q" defaultValue={filters.q} placeholder="Titre ou entreprise" />
        )}
      </Field>
      <Field label="Statut" icon="Sparkles">
        {(props) => (
          <select {...props} className="control" name="status" defaultValue={filters.status}>
            <option value="">Tous statuts</option>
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
            <option value="">Tous types</option>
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
                {score === 0 ? 'Tout score' : `Score ${score}+`}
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
          Filtrer
        </Button>
      </div>
    </form>
    </details>
  );
}

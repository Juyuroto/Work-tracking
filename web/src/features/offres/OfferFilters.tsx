'use client';

import type { FormEvent } from 'react';
import Button from '@/components/ui/Button';
import Field from '@/components/ui/Field';
import { OFFER_KIND_LABELS, OFFER_STATUS_LABELS } from '@/lib/labels';
import { filtersFromForm, MIN_SCORE_CHOICES } from './filters';
import type { OfferFilters as Filters } from './filters';
import '@/assets/css/OfferFilters.css';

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
      <Field label="Recherche">
        {(props) => (
          <input {...props} className="control" type="search" name="q" defaultValue={filters.q} placeholder="Titre ou entreprise" />
        )}
      </Field>
      <Field label="Statut">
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
      <Field label="Type">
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
      <Field label="Score minimum">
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
      <Field label="Tri">
        {(props) => (
          <select {...props} className="control" name="sort" defaultValue={filters.sort}>
            <option value="score">Meilleur score</option>
            <option value="recent">Plus récentes</option>
          </select>
        )}
      </Field>
      <div className="offer-filters__submit">
        <Button type="submit" variant="primary">
          Rechercher
        </Button>
      </div>
    </form>
  );
}

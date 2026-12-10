import Icon from '@/components/ui/Icon';
import StatTile from '@/components/ui/StatTile';
import { scoreLevel } from '@/lib/score.ts';
import type { ProfileForm } from './form';
import { summarizePeriods } from './timeline';
import '@/assets/css/ProfileSummary.css';

function count(items: string[]): number {
  return items.filter((item) => item.trim() !== '').length;
}

export function parseScore(value: string): number | null {
  return value.trim() === '' ? null : Number(value);
}

export default function ProfileSummary({ form }: { form: ProfileForm }) {
  const period = summarizePeriods(form.recherche);
  const score = parseScore(form.scoreMin);
  return (
    <section className="grid-tiles profile-summary" aria-label="Résumé du profil">
      <StatTile label="Technos" value={count(form.technosPlus)} icon="Wrench" tone="accent" />
      <StatTile label="Domaines" value={count(form.domaines)} icon="Target" tone="info" />
      <StatTile label="Lieux" value={count(form.prioritaires)} icon="MapPin" tone="success" />
      <div className="profile-summary__tile">
        <span className="icon-pill tone-warning">
          <Icon name="CalendarRange" />
        </span>
        <span className="profile-summary__period">{period || '—'}</span>
        <span className="profile-summary__label">Période</span>
      </div>
      <div className="profile-summary__tile">
        <span className="icon-pill tone-accent">
          <Icon name="Bell" />
        </span>
        <span className="profile-summary__period">{score === null ? '—' : score}</span>
        <span className="profile-summary__label">Seuil · {scoreLevel(score).label}</span>
      </div>
    </section>
  );
}

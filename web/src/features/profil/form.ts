import type { OfferKind, Profile } from '@/lib/api/types.ts';

export interface PeriodForm {
  type: OfferKind;
  debut: string;
  fin: string;
  commentaire: string;
}

export interface ProfileForm {
  recherche: PeriodForm[];
  domaines: string[];
  technosPlus: string[];
  prioritaires: string[];
  remoteAccepte: boolean;
  ailleurs: string;
  exclusions: string[];
  entreprisesCibles: string[];
  entreprisesExclues: string[];
  scoreMin: string;
}

export const EMPTY_PERIOD: PeriodForm = { type: 'stage', debut: '', fin: '', commentaire: '' };

const MONTH_PATTERN = /^\d{4}-(0[1-9]|1[0-2])$/;

const KNOWN_FIELDS = [
  /^recherche\.\d+\.(type|debut|fin|commentaire)$/,
  /^(domaines|technos_plus|exclusions|entreprises_cibles|entreprises_exclues|lieux\.prioritaires)(\.\d+)?$/,
  /^lieux\.(remote_accepte|ailleurs)$/,
  /^score_min_notification$/,
];

export function profileToForm(profile: Profile): ProfileForm {
  return {
    recherche: profile.recherche.map((period) => ({
      type: period.type,
      debut: period.debut,
      fin: period.fin ?? '',
      commentaire: period.commentaire ?? '',
    })),
    domaines: [...profile.domaines],
    technosPlus: [...profile.technos_plus],
    prioritaires: [...profile.lieux.prioritaires],
    remoteAccepte: profile.lieux.remote_accepte,
    ailleurs: profile.lieux.ailleurs ?? '',
    exclusions: [...profile.exclusions],
    entreprisesCibles: [...profile.entreprises_cibles],
    entreprisesExclues: [...profile.entreprises_exclues],
    scoreMin: String(profile.score_min_notification),
  };
}

function cleanList(items: string[]): string[] {
  return items.map((item) => item.trim()).filter((item) => item !== '');
}

export function formToProfile(form: ProfileForm): Profile {
  const ailleurs = form.ailleurs.trim();
  return {
    recherche: form.recherche.map((period) => {
      const fin = period.fin.trim();
      const commentaire = period.commentaire.trim();
      return {
        type: period.type,
        debut: period.debut.trim(),
        ...(fin && { fin }),
        ...(commentaire && { commentaire }),
      };
    }),
    domaines: cleanList(form.domaines),
    technos_plus: cleanList(form.technosPlus),
    lieux: {
      prioritaires: cleanList(form.prioritaires),
      remote_accepte: form.remoteAccepte,
      ...(ailleurs && { ailleurs }),
    },
    exclusions: cleanList(form.exclusions),
    entreprises_cibles: cleanList(form.entreprisesCibles),
    entreprises_exclues: cleanList(form.entreprisesExclues),
    score_min_notification: Number(form.scoreMin),
  };
}

export function validateForm(form: ProfileForm): Record<string, string> {
  const errors: Record<string, string> = {};
  form.recherche.forEach((period, index) => {
    const debut = period.debut.trim();
    const fin = period.fin.trim();
    if (!debut) errors[`recherche.${index}.debut`] = 'Le début est obligatoire.';
    else if (!MONTH_PATTERN.test(debut)) errors[`recherche.${index}.debut`] = 'Format attendu : AAAA-MM.';
    if (fin && !MONTH_PATTERN.test(fin)) errors[`recherche.${index}.fin`] = 'Format attendu : AAAA-MM.';
    else if (fin && debut && MONTH_PATTERN.test(debut) && fin < debut) {
      errors[`recherche.${index}.fin`] = 'La fin doit suivre le début.';
    }
  });
  const score = Number(form.scoreMin);
  if (form.scoreMin.trim() === '' || !Number.isInteger(score) || score < 0 || score > 100) {
    errors.score_min_notification = 'Entrez un entier entre 0 et 100.';
  }
  return errors;
}

export function unplacedErrors(errors: Record<string, string>): string[] {
  return Object.entries(errors)
    .filter(([field]) => !KNOWN_FIELDS.some((pattern) => pattern.test(field)))
    .map(([field, message]) => `${field} : ${message}`);
}

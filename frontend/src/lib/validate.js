// Sans import serveur : ce module est aussi utilisé par des composants client.

export const APPLICATION_STATUSES = [
  { value: 'a_postuler', label: 'À postuler' },
  { value: 'envoyee', label: 'Envoyée' },
  { value: 'relancee', label: 'Relancée' },
  { value: 'entretien', label: 'Entretien' },
  { value: 'offre', label: 'Offre' },
  { value: 'refus', label: 'Refus' },
  { value: 'sans_reponse', label: 'Sans réponse' },
];

export const APPLICATION_KINDS = [
  { value: 'stage', label: 'Stage' },
  { value: 'alternance', label: 'Alternance' },
  { value: 'cdi', label: 'CDI' },
  { value: 'cdd', label: 'CDD' },
  { value: 'autre', label: 'Autre' },
];

export const INTERACTION_KINDS = [
  { value: 'mail', label: 'Mail' },
  { value: 'appel', label: 'Appel' },
  { value: 'entretien', label: 'Entretien' },
  { value: 'salon', label: 'Salon' },
  { value: 'autre', label: 'Autre' },
];

export class ValidationError extends Error {}

const fail = (message) => {
  throw new ValidationError(message);
};

// Chaîne trimée ; vide → null (ou erreur si required).
function clean(value, label, required) {
  const s = typeof value === 'string' ? value.trim() : '';
  if (!s && required) fail(`${label} : champ obligatoire.`);
  return s || null;
}

export function validId(value, label = 'Identifiant') {
  const s = typeof value === 'string' ? value.trim() : String(value ?? '');
  if (!/^[1-9]\d{0,14}$/.test(s)) fail(`${label} : identifiant invalide.`);
  return Number(s);
}

export function optionalId(value, label) {
  return clean(value, label, false) === null ? null : validId(value, label);
}

export function validText(value, label, max = 200, { required = false } = {}) {
  const s = clean(value, label, required);
  if (s !== null && s.length > max) fail(`${label} : ${max} caractères maximum.`);
  return s;
}

export function validDate(value, label, { required = false } = {}) {
  const s = clean(value, label, required);
  if (s === null) return null;
  const d = new Date(`${s}T00:00:00Z`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s) || Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== s) {
    fail(`${label} : date invalide (AAAA-MM-JJ).`);
  }
  return s;
}

export function validUrl(value, label) {
  const s = validText(value, label, 500);
  if (s === null) return null;
  let u;
  try {
    u = new URL(s);
  } catch {
    fail(`${label} : lien invalide.`);
  }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') fail(`${label} : lien http(s) uniquement.`);
  return s;
}

export function validEmail(value, label = 'E-mail') {
  const s = validText(value, label, 200);
  if (s !== null && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s)) fail(`${label} : adresse invalide.`);
  return s;
}

export function validChoice(value, list, label) {
  if (!list.some((o) => o.value === value)) fail(`${label} : valeur non autorisée.`);
  return value;
}

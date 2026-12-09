export const DISCARD_PRESETS = [
  'Hors profil',
  'Mauvaise localisation',
  'Entreprise non souhaitée',
  'Déjà vue ou doublon',
  'Autre',
];

const OTHER_PRESET = 'Autre';

export function buildDiscardReason(preset: string, detail: string): string | null {
  const text = detail.trim();
  if (!preset) return text || null;
  if (preset === OTHER_PRESET) return text || null;
  return text ? `${preset} : ${text}` : preset;
}

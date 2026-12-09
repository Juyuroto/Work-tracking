const DAY_MS = 86_400_000;

export function relativeDay(day: string, today: string): string {
  const diff = Math.round((Date.parse(`${day}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / DAY_MS);
  if (diff === 0) return 'Aujourd’hui';
  if (diff === -1) return 'Hier';
  if (diff === 1) return 'Demain';
  const abs = Math.abs(diff);
  const text = abs < 30 ? `${abs} j` : abs < 365 ? `${Math.round(abs / 30)} mois` : `${Math.round(abs / 365)} an${abs >= 730 ? 's' : ''}`;
  return diff < 0 ? `Il y a ${text}` : `Dans ${text}`;
}

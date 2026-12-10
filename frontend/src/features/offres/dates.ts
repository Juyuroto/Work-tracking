const MONTHS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];

export function formatStart(startOn: string | null | undefined): string | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(startOn ?? '');
  if (!match) return null;
  const month = MONTHS[Number(match[2]) - 1];
  return month ? `Début ${month} ${match[1]}` : null;
}

export function formatMonths(months: number | null | undefined): string | null {
  if (months == null || !Number.isFinite(months) || months <= 0) return null;
  return `${months} mois`;
}

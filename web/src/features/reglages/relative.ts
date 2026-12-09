const FORMAT = new Intl.RelativeTimeFormat('fr', { numeric: 'auto' });

const UNITS: { unit: Intl.RelativeTimeFormatUnit; seconds: number }[] = [
  { unit: 'year', seconds: 31536000 },
  { unit: 'month', seconds: 2592000 },
  { unit: 'day', seconds: 86400 },
  { unit: 'hour', seconds: 3600 },
  { unit: 'minute', seconds: 60 },
];

export function relativeTime(iso: string, now: number = Date.now()): string {
  const delta = Math.round((new Date(iso).getTime() - now) / 1000);
  const found = UNITS.find(({ seconds }) => Math.abs(delta) >= seconds);
  if (!found) return 'à l’instant';
  return FORMAT.format(Math.trunc(delta / found.seconds), found.unit);
}

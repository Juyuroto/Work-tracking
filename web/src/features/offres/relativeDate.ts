const UNITS: { unit: Intl.RelativeTimeFormatUnit; seconds: number }[] = [
  { unit: 'month', seconds: 30 * 86400 },
  { unit: 'day', seconds: 86400 },
  { unit: 'hour', seconds: 3600 },
  { unit: 'minute', seconds: 60 },
];

const formatter = new Intl.RelativeTimeFormat('fr', { numeric: 'auto' });

export function relativeTime(iso: string, now: Date = new Date()): string {
  const seconds = Math.round((new Date(iso).getTime() - now.getTime()) / 1000);
  const found = UNITS.find(({ seconds: size }) => Math.abs(seconds) >= size);
  if (!found) return formatter.format(0, 'minute');
  return formatter.format(Math.trunc(seconds / found.seconds), found.unit);
}

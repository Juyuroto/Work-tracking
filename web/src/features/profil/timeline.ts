const MONTH_PATTERN = /^(\d{4})-(0[1-9]|1[0-2])$/;
const MONTH_FORMAT = new Intl.DateTimeFormat('fr-FR', { month: 'short', year: 'numeric', timeZone: 'UTC' });

export const MAX_TIMELINE_CELLS = 24;

function monthIndex(value: string): number | null {
  const match = MONTH_PATTERN.exec(value.trim());
  if (!match) return null;
  return Number(match[1]) * 12 + Number(match[2]) - 1;
}

export function monthSpan(debut: string, fin: string): number | null {
  const start = monthIndex(debut);
  const end = monthIndex(fin);
  if (start === null || end === null || end < start) return null;
  return end - start + 1;
}

export function formatMonth(value: string): string {
  const match = MONTH_PATTERN.exec(value.trim());
  if (!match) return '';
  return MONTH_FORMAT.format(new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, 1)));
}

export function periodLabel(debut: string, fin: string): string {
  const start = formatMonth(debut);
  if (!start) return 'Début à renseigner';
  const end = formatMonth(fin);
  const span = monthSpan(debut, fin);
  if (!end || span === null) return `À partir de ${start}`;
  return `${start} → ${end} · ${span} mois`;
}

export function summarizePeriods(periods: { debut: string; fin: string }[]): string {
  const starts = periods.map((period) => period.debut.trim()).filter((value) => monthIndex(value) !== null).sort();
  const first = starts[0];
  if (!first) return '';
  const ends = periods.map((period) => period.fin.trim()).filter((value) => monthIndex(value) !== null);
  const last = [...ends, ...starts].sort().at(-1) ?? first;
  return first === last ? formatMonth(first) : `${formatMonth(first)} → ${formatMonth(last)}`;
}

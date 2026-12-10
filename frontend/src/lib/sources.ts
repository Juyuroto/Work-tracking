const SOURCE_LABELS: Record<string, string> = {
  labonnealternance: 'La bonne alternance',
  france_travail: 'France Travail',
  wttj: 'Welcome to the Jungle',
  hellowork: 'HelloWork',
  apec: 'APEC',
  site_entreprise: 'Site de l’entreprise',
};

export function sourceLabel(source: string | null | undefined): string {
  if (!source) return '';
  if (Object.hasOwn(SOURCE_LABELS, source)) return SOURCE_LABELS[source] ?? source;
  const text = source.replaceAll('_', ' ');
  return text.charAt(0).toUpperCase() + text.slice(1);
}

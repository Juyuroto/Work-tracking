export interface RecapLine {
  label: string;
  text: string;
}

const LABELLED = /^(\p{L}[^.:]{0,29}:)(?:\s+(.*)|$)/u;

export function parseRecap(description: string): RecapLine[] {
  return description
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const match = LABELLED.exec(line);
      return match ? { label: match[1] ?? '', text: match[2] ?? '' } : { label: '', text: line };
    });
}

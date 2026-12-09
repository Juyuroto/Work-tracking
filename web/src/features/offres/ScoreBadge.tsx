import Badge from '@/components/ui/Badge';
import type { BadgeTone } from '@/components/ui/Badge';

const HIGH_SCORE = 80;
const MEDIUM_SCORE = 60;

export function scoreTone(score: number): BadgeTone {
  if (score >= HIGH_SCORE) return 'success';
  if (score >= MEDIUM_SCORE) return 'warning';
  return 'neutral';
}

export default function ScoreBadge({ score }: { score: number | undefined }) {
  if (score === undefined) return <Badge tone="neutral">Non noté</Badge>;
  return <Badge tone={scoreTone(score)}>Score {score}/100</Badge>;
}

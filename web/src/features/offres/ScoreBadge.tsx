import ScoreRing from '@/components/ui/ScoreRing';

export default function ScoreBadge({ score }: { score: number | undefined }) {
  return <ScoreRing score={score} />;
}

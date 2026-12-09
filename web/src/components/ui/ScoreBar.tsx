import { clampScore, isRated, scoreDescription, scoreLevel } from '@/lib/score.ts';
import '@/assets/css/ScoreBar.css';

const BAR_WIDTH = 64;
const BAR_HEIGHT = 8;

export default function ScoreBar({ score }: { score: number | null | undefined }) {
  const level = scoreLevel(score);
  const rated = isRated(score);
  const value = rated ? clampScore(score) : 0;
  return (
    <span className={`score-bar score-bar--${level.tone}`} role="img" aria-label={scoreDescription(score)}>
      <svg className="score-bar__svg" viewBox={`0 0 ${BAR_WIDTH} ${BAR_HEIGHT}`} aria-hidden="true" focusable="false">
        <rect className="score-bar__track" width={BAR_WIDTH} height={BAR_HEIGHT} rx={BAR_HEIGHT / 2} />
        {value > 0 && <rect className="score-bar__fill" width={(value * BAR_WIDTH) / 100} height={BAR_HEIGHT} rx={BAR_HEIGHT / 2} />}
      </svg>
      <span className="score-bar__value" aria-hidden="true">
        {rated ? value : '—'}
      </span>
    </span>
  );
}

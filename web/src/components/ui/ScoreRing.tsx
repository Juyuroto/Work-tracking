import { clampScore, isRated, scoreDescription, scoreLevel } from '@/lib/score.ts';
import '@/assets/css/ScoreRing.css';

interface ScoreRingProps {
  score: number | null | undefined;
  size?: 'md' | 'lg';
}

const CENTER = 24;
const RADIUS = 20;
const STROKE = 5;
const UNRATED_DASH = '3 4';

export default function ScoreRing({ score, size = 'md' }: ScoreRingProps) {
  const level = scoreLevel(score);
  const rated = isRated(score);
  const value = rated ? clampScore(score) : 0;
  return (
    <span className={`score-ring score-ring--${size} score-ring--${level.tone}`} role="img" aria-label={scoreDescription(score)}>
      <svg className="score-ring__svg" viewBox="0 0 48 48" aria-hidden="true" focusable="false">
        <circle className="score-ring__track" cx={CENTER} cy={CENTER} r={RADIUS} strokeWidth={STROKE} fill="none" />
        {rated ? (
          value > 0 && (
            <circle
              className="score-ring__arc"
              cx={CENTER}
              cy={CENTER}
              r={RADIUS}
              strokeWidth={STROKE}
              fill="none"
              pathLength={100}
              strokeDasharray={`${value} 100`}
              strokeLinecap="round"
              transform={`rotate(-90 ${CENTER} ${CENTER})`}
            />
          )
        ) : (
          <circle className="score-ring__arc" cx={CENTER} cy={CENTER} r={RADIUS} strokeWidth={STROKE} fill="none" strokeDasharray={UNRATED_DASH} />
        )}
      </svg>
      <span className="score-ring__value" aria-hidden="true">
        {rated ? value : '—'}
      </span>
    </span>
  );
}

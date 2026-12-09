import type { IconName } from './icons.ts';

export type ScoreTone = 'low' | 'medium' | 'good' | 'excellent' | 'none';

export interface ScoreLevel {
  tone: ScoreTone;
  label: string;
  icon: IconName;
}

const MEDIUM_FROM = 40;
const GOOD_FROM = 60;
const EXCELLENT_FROM = 80;
const MAX_SCORE = 100;

export function isRated(score: number | null | undefined): score is number {
  return typeof score === 'number' && Number.isFinite(score);
}

export function clampScore(score: number): number {
  return Math.min(MAX_SCORE, Math.max(0, Math.round(score)));
}

export function scoreLevel(score: number | null | undefined): ScoreLevel {
  if (!isRated(score)) return { tone: 'none', label: 'Non noté', icon: 'CircleDashed' };
  const value = clampScore(score);
  if (value >= EXCELLENT_FROM) return { tone: 'excellent', label: 'Excellent', icon: 'Star' };
  if (value >= GOOD_FROM) return { tone: 'good', label: 'Bon', icon: 'ArrowUp' };
  if (value >= MEDIUM_FROM) return { tone: 'medium', label: 'Moyen', icon: 'Minus' };
  return { tone: 'low', label: 'Faible', icon: 'ArrowDown' };
}

export function scoreDescription(score: number | null | undefined): string {
  if (!isRated(score)) return 'Non noté';
  return `Score ${clampScore(score)} sur ${MAX_SCORE}, ${scoreLevel(score).label.toLowerCase()}`;
}

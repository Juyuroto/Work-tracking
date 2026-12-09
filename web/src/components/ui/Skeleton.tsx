import '@/assets/css/Skeleton.css';

export type SkeletonShape = 'line' | 'number' | 'circle' | 'tile' | 'card';

export default function Skeleton({ shape = 'card', count = 1 }: { shape?: SkeletonShape; count?: number }) {
  return Array.from({ length: count }, (_, index) => <span key={index} className={`skeleton skeleton--${shape}`} aria-hidden="true" />);
}

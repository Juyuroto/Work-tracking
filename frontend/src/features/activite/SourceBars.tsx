import Icon from '@/components/ui/Icon';
import { sourceLabel } from '@/lib/sources';
import { offerSourceIcon } from '@/lib/visual';
import type { SourceBar } from './runs';
import '@/assets/css/SourceBars.css';

export default function SourceBars({ bars }: { bars: SourceBar[] }) {
  return (
    <ul className="source-bars" aria-label="Sources">
      {bars.map((bar) => (
        <li key={bar.name} className="source-bars__item">
          <span className="source-bars__name" title={sourceLabel(bar.name)}>
            <Icon name={offerSourceIcon(bar.name)} size="sm" />
            <span className="source-bars__label">{sourceLabel(bar.name)}</span>
          </span>
          <svg className="source-bars__chart" viewBox="0 0 100 10" preserveAspectRatio="none" aria-hidden="true" focusable="false">
            <rect className="source-bars__track" width="100" height="4" />
            <rect className="source-bars__seen" width={bar.seenPct} height="4" />
            <rect className="source-bars__track" y="6" width="100" height="4" />
            <rect className="source-bars__added" y="6" width={bar.addedPct} height="4" />
          </svg>
          <span className="source-bars__text">{bar.text}</span>
        </li>
      ))}
    </ul>
  );
}

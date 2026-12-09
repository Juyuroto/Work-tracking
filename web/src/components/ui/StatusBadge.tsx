import type { ApplicationStatus, OfferStatus } from '@/lib/api/types.ts';
import { APPLICATION_STATUS_LABELS, OFFER_STATUS_LABELS } from '@/lib/labels.ts';
import { APPLICATION_STATUS_ICONS, OFFER_STATUS_ICONS } from '@/lib/visual.ts';
import Badge from './Badge';

type StatusBadgeProps = (
  | { kind: 'application'; status: ApplicationStatus }
  | { kind: 'offer'; status: OfferStatus }
) & { compact?: boolean };

export default function StatusBadge(props: StatusBadgeProps) {
  const { compact = false } = props;
  if (props.kind === 'application') {
    const { status } = props;
    return <Badge tone={status} icon={APPLICATION_STATUS_ICONS[status]} compact={compact} label={APPLICATION_STATUS_LABELS[status]}>{APPLICATION_STATUS_LABELS[status]}</Badge>;
  }
  const { status } = props;
  return <Badge tone={status} icon={OFFER_STATUS_ICONS[status]} compact={compact} label={OFFER_STATUS_LABELS[status]}>{OFFER_STATUS_LABELS[status]}</Badge>;
}

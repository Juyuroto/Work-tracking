import Badge from '@/components/ui/Badge';
import type { BadgeTone } from '@/components/ui/Badge';
import type { ApplicationStatus } from '@/lib/api/types';
import { APPLICATION_STATUS_LABELS } from '@/lib/labels';

const TONES: Record<ApplicationStatus, BadgeTone> = {
  a_postuler: 'neutral',
  envoyee: 'info',
  relancee: 'warning',
  entretien: 'success',
  offre: 'success',
  refus: 'danger',
  sans_reponse: 'neutral',
};

export default function StatusBadge({ status }: { status: ApplicationStatus }) {
  return <Badge tone={TONES[status]}>{APPLICATION_STATUS_LABELS[status]}</Badge>;
}

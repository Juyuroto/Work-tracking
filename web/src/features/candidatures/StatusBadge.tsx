import GenericStatusBadge from '@/components/ui/StatusBadge';
import type { ApplicationStatus } from '@/lib/api/types';

export default function StatusBadge({ status }: { status: ApplicationStatus }) {
  return <GenericStatusBadge kind="application" status={status} />;
}

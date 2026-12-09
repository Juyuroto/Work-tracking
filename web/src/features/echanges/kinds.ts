import type { InteractionKind } from '@/lib/api/types.ts';
import type { Tone } from '@/lib/visual.ts';

export const KIND_TONES: Record<InteractionKind, Tone> = {
  mail: 'info',
  appel: 'success',
  entretien: 'entretien',
  salon: 'warning',
  autre: 'neutral',
};

import type { BadgeTone } from '../system/ui';
import type { BookingStatus } from '../../lib/portal/types';

/** Badge tone for each booking status; replaces the old p-status--* classes. */
export const statusTone: Record<BookingStatus, BadgeTone> = {
  discussion: 'neutral',
  awaiting_deposit: 'warning',
  confirmed: 'success',
  shot: 'neutral',
  selecting: 'warning',
  retouching: 'accent',
  delivered: 'accent',
  completed: 'success',
  cancelled: 'danger',
};

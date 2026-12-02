import 'server-only';
import { getServiceContext } from '@/server/app-context';
import { listAttentionItems } from '@/server/services/attention';
import { swissToday } from '@/server/services/fx/dates';
import type { ServedAttentionItems } from './use-attention-items';

/**
 * The notifications bell's Attention items, worked out on every render (ADR-0019) and streamed
 * in, so the page never waits on them: started here, not awaited. The bell's button renders and
 * hydrates with the shell, and only its dot and list wait for them.
 */
export function streamAttentionItems(): ServedAttentionItems {
  return getServiceContext().then((ctx) => listAttentionItems(ctx, { today: swissToday() }));
}

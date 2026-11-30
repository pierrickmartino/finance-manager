import type { ReactElement } from 'react';
import { PageSkeleton } from '@/components/page-skeleton';

/** Shown while Categories per interval opens, until its shell renders and its table streams in. */
export default function Loading(): ReactElement {
  return <PageSkeleton label="Loading Categories per interval" />;
}

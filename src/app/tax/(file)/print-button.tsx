'use client';

import type { ReactElement } from 'react';
import { SECONDARY_BUTTON_CLASS } from '@/components/surface';

/** Opens the browser's own print dialog, on the Tax file's summary (`print-summary.tsx`). */
export function PrintButton(): ReactElement {
  return (
    <button type="button" className={SECONDARY_BUTTON_CLASS} onClick={() => window.print()}>
      Print
    </button>
  );
}

'use client';

import type { ReactElement } from 'react';
import { SECONDARY_BUTTON_CLASS } from '@/components/surface';

/**
 * Opens the browser's own print dialog, on the Tax file's summary (`print-summary.tsx`). A phone's
 * header has no room for it beside the title: there the browser's own menu prints the same.
 */
export function PrintButton(): ReactElement {
  return (
    <button
      type="button"
      className={`max-sm:hidden ${SECONDARY_BUTTON_CLASS}`}
      onClick={() => window.print()}
    >
      Print
    </button>
  );
}

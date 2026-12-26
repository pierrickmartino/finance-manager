'use client';

import { useLayoutEffect } from 'react';
import { useGuardedPush } from '@/components/unsaved-changes';
import { keyPressOf, listStepFor } from '@/lib/list-step-keys';

interface ListStepKeysProps {
  /** The previous item (a Transaction's detail, an Unclassified group), or null at the start. */
  previousHref: string | null;
  /** The next item, or null at the end of the list. */
  nextHref: string | null;
}

/**
 * `j` opens the next item of a list and `k` the previous one, unless typing or at an end: a
 * Transaction from its detail, a group on the Unclassified page. Like the Previous / Next
 * links, they ask before discarding unsaved edits (spec #152, story 27).
 */
export function ListStepKeys({ previousHref, nextHref }: ListStepKeysProps): null {
  const stepTo = useGuardedPush();

  // A layout effect, so the keys work from the moment the stepper shows: React holds passive
  // effects back until a running view transition (the open's morph, ADR-0012) has ended.
  useLayoutEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      // An item drawer over the list (Edit) takes the keys: a step would leave what it edits.
      if (event.defaultPrevented || document.querySelector('[data-vaul-drawer]')) return;
      const step = listStepFor(keyPressOf(event));
      const href = step === 'next' ? nextHref : step === 'previous' ? previousHref : null;
      if (!href) return;
      event.preventDefault();
      stepTo(href);
    }
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [previousHref, nextHref, stepTo]);

  return null;
}

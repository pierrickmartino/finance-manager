'use client';

import type { ReactElement, ReactNode } from 'react';
import { logoutAction } from '@/app/login/actions';
import { useConfirmLeave } from '@/components/unsaved-changes';

/** Signs out through its button, asking first while the page holds unsaved edits. */
export function SignOutForm({ children }: { children: ReactNode }): ReactElement {
  const confirmLeave = useConfirmLeave();
  return (
    <form
      action={logoutAction}
      onSubmit={(event) => {
        if (!confirmLeave()) event.preventDefault();
      }}
    >
      {children}
    </form>
  );
}

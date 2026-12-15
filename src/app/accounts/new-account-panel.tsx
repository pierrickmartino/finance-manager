'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useId } from 'react';
import { CARD_CLASS, LINK_BUTTON_CLASS, SECTION_TITLE_CLASS } from '@/components/surface';
import type { ActionResult } from '@/server/actions';
import type { Account } from '@/server/services/accounts';
import type { AccountKind } from '@/server/services/accounts/input';
import type { Bank } from '@/server/services/banks';
import { AccountForm } from './account-form';
import { usePendingGo } from './accounts-pending';
import { createAccountAction } from './actions';
import { accountsHref } from './view';

interface NewAccountPanelProps {
  banks: Bank[];
  /** The requested `?date=`, kept on the way back. */
  date: string;
  /** The kind the list is narrowed to: the form's kind to start with, and kept on the way back. */
  kind?: AccountKind;
  /** Whether there is an Account to go back to; none on the very first one. */
  canCancel: boolean;
}

/**
 * The detail pane's New Account form. A created Account is selected right away, said in the page's
 * status region, with focus on its pane's heading; Cancel goes back to the list's selection.
 */
export function NewAccountPanel({ banks, date, kind, canCancel }: NewAccountPanelProps) {
  const headingId = useId();
  const router = useRouter();
  const go = usePendingGo();

  async function create(
    previous: ActionResult<Account> | null,
    formData: FormData,
  ): Promise<ActionResult<Account>> {
    const result = await createAccountAction(previous, formData);
    if (!result.ok) return result;
    const href = accountsHref({ account: result.data.id, date, kind });
    const arrival = { announce: `Account ${result.data.name} added.`, focusDetail: true };
    if (go) go(href, { type: 'account', id: result.data.id }, arrival);
    else router.push(href, { scroll: false });
    return result;
  }

  return (
    <section aria-labelledby={headingId} className={`${CARD_CLASS} flex flex-col gap-3 p-5`}>
      <div className="flex items-center justify-between gap-3">
        <h2 id={headingId} className={SECTION_TITLE_CLASS}>
          New Account
        </h2>
        {canCancel && (
          <Link
            href={accountsHref({ date, kind })}
            scroll={false}
            className={`touch-target ${LINK_BUTTON_CLASS}`}
          >
            Cancel
          </Link>
        )}
      </div>
      <AccountForm banks={banks} action={create} submitLabel="Add Account" defaultKind={kind} />
    </section>
  );
}

import Link from 'next/link';
import { TAB_CLASS, TAB_LIST_CLASS } from '@/components/surface';
import { accountHref, type AccountTab } from '@/lib/accounts/links';

const TAB_LABELS: Record<AccountTab, string> = { ledger: 'Ledger', manage: 'Manage' };
const TABS = Object.keys(TAB_LABELS) as AccountTab[];

interface AccountTabsProps {
  accountId: string;
  tab: AccountTab;
}

/** The Account page's tabs, kept in its URL (`?tab=`): the Ledger (the default) and Manage. */
export function AccountTabs({ accountId, tab }: AccountTabsProps) {
  return (
    <nav aria-label="Account" className={TAB_LIST_CLASS}>
      {TABS.map((candidate) => {
        const isOpen = candidate === tab;
        return (
          <Link
            key={candidate}
            href={accountHref(accountId, { tab: candidate })}
            scroll={false}
            aria-current={isOpen ? 'page' : undefined}
            className={isOpen ? TAB_CLASS.on : TAB_CLASS.off}
          >
            {TAB_LABELS[candidate]}
          </Link>
        );
      })}
    </nav>
  );
}

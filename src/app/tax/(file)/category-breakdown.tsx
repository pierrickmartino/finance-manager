import Link from 'next/link';
import type { ReactElement } from 'react';
import { FIGURE_UNDERLINE_IN_GROUP_CLASS } from '@/app/analytics/card/figure-link';
import { TotalAmount } from '@/components/total-amount';
import type { Formatter } from '@/lib/format';
import { plural } from '@/lib/reporting/drill-summary';
import { taxDrillHref } from '@/lib/tax/links';
import type { TaxAccountTotal, TaxCategoryTotal } from '@/server/services/tax';
import { PartialMark, TotalLink } from './total-link';

/** A fold's own line: small and quiet, tall enough for a finger. */
export const FOLD_CLASS =
  'w-fit cursor-pointer py-1 text-sm text-muted hover:text-ink pointer-coarse:py-3';

interface CategoryBreakdownProps {
  categories: readonly TaxCategoryTotal[];
  year: number;
  fmt: Formatter;
}

/** Categories with their totals, each unfolding into the Accounts it adds up. */
export function CategoryBreakdown({ categories, year, fmt }: CategoryBreakdownProps): ReactElement {
  return (
    <ul className="divide-y divide-rule border-t border-rule">
      {categories.map((category) => (
        <CategoryRow key={category.id} category={category} year={year} fmt={fmt} />
      ))}
    </ul>
  );
}

interface CategoryRowProps {
  category: TaxCategoryTotal;
  year: number;
  fmt: Formatter;
}

function CategoryRow({ category, year, fmt }: CategoryRowProps) {
  const { id, name, groupName, accounts } = category;
  const accountCount = plural(accounts.length, 'Account');
  const hrefOf = (accountId?: string) => taxDrillHref({ year, section: 'category', id, accountId });
  return (
    <li className="py-2 text-sm">
      <div className="flex items-baseline justify-between gap-4">
        <p className="min-w-0 break-words">
          <span className="text-muted">{groupName} › </span>
          <span>{name}</span>
        </p>
        <TotalLink total={category} name={name} href={hrefOf()} fmt={fmt} />
      </div>
      <details>
        <summary aria-label={`${accountCount} of ${name}`} className={FOLD_CLASS}>
          {accountCount}
        </summary>
        <ul aria-label={`Accounts of ${name}`} className="pl-4">
          {accounts.map((account) => (
            <AccountRow key={account.id} account={account} href={hrefOf(account.id)} fmt={fmt} />
          ))}
        </ul>
      </details>
    </li>
  );
}

interface AccountRowProps {
  account: TaxAccountTotal;
  href: string;
  fmt: Formatter;
}

/** One Account's part of a total, the whole row its link. */
export function AccountRow({ account, href, fmt }: AccountRowProps) {
  return (
    <li>
      <Link
        href={href}
        className="group flex items-baseline justify-between gap-4 rounded-md py-1.5 hover:bg-sunken pointer-coarse:py-3"
      >
        <span className="min-w-0 break-words">
          {account.name} <span className="text-muted">{account.bankName}</span>
        </span>{' '}
        <span className="shrink-0 tabular-nums">
          <span className={FIGURE_UNDERLINE_IN_GROUP_CLASS}>
            <TotalAmount minor={account.chfMinor} fmt={fmt} />
          </span>
          <PartialMark total={account} />
        </span>
      </Link>
    </li>
  );
}

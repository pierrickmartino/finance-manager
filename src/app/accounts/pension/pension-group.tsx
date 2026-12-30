import { TotalAmount } from '@/components/total-amount';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { NAV_FORWARD } from '@/components/nav-transition';
import { EditButton } from '@/components/edit-button';
import { EditDrawer } from '@/components/edit-drawer';
import { CARD_CLASS, SECTION_TITLE_CLASS } from '@/components/surface';
import { accountHref } from '@/lib/accounts/links';
import { BASE_CURRENCY } from '@/lib/currency';
import type { Formatter } from '@/lib/format';
import { lifePolicyPath, pensionAssetPath } from '@/lib/pension/links';
import { PENSION_ASSET_TYPE_LABELS, tiedTo3aLabel } from '@/lib/pension/types';
import type { HolderPension, PensionAccount, PensionGroup } from '@/server/services/pension';
import { rowClass } from '../view';
import { AssetRows } from './asset-rows';
import { DeleteHolderButton, EditHolderForm } from './holder-forms';

interface GroupSectionProps {
  id: string;
  title: string;
  group: PensionGroup;
  fmt: Formatter;
  /** A quiet line under the rows. */
  note?: string;
  /** What else the group holds, in rows under its 3a Accounts. */
  assets?: ReactNode;
  /** What manages the group, in the card's head. */
  action?: ReactNode;
  /** The drawer the action opens. */
  children?: ReactNode;
}

/** A card headed by a name and its total in CHF, with a row per 3a Account, then `assets`. */
function GroupSection({
  id,
  title,
  group,
  fmt,
  note,
  assets,
  action,
  children,
}: GroupSectionProps) {
  return (
    <section aria-labelledby={id} className={`${CARD_CLASS} flex flex-col gap-2 p-4`}>
      <div className="flex min-h-7 flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <h2 id={id} className={`${SECTION_TITLE_CLASS} min-w-0 break-words`}>
          {title}
        </h2>
        <div className="flex items-center gap-2">
          {action}
          <p className="font-medium whitespace-nowrap tabular-nums">
            <span className="sr-only">Total </span>
            <TotalAmount minor={group.totalMinor} fmt={fmt} />
            {group.isPartial && <span className="text-sm text-muted"> (partial)</span>}
          </p>
        </div>
      </div>
      {group.accounts.length > 0 && (
        <ul className="-mx-2 flex flex-col">
          {group.accounts.map((account) => (
            <li key={account.id}>
              <AccountRow account={account} fmt={fmt} />
            </li>
          ))}
        </ul>
      )}
      {assets}
      {note && <p className="text-sm text-muted">{note}</p>}
      {children}
    </section>
  );
}

/** A 3a Account: its name and Bank, then its balance in CHF, opening its Account page. */
function AccountRow({ account, fmt }: { account: PensionAccount; fmt: Formatter }) {
  const isForeign = account.currency !== BASE_CURRENCY;
  return (
    <Link
      transitionTypes={NAV_FORWARD}
      href={accountHref(account.id)}
      className={`flex ${rowClass(false, false)}`}
    >
      <span className="flex min-w-0 flex-col">
        <span className="truncate" title={account.name}>
          {account.name}
        </span>
        <span className="truncate text-xs text-muted">3a Account · {account.bankName}</span>
      </span>
      <span className="flex shrink-0 flex-col items-end whitespace-nowrap tabular-nums">
        {account.valueMinor === null ? (
          <span className="text-muted">No FX rate</span>
        ) : (
          <span>{fmt.amount(account.valueMinor, { currency: BASE_CURRENCY })}</span>
        )}
        {isForeign && (
          <span className="text-xs text-muted">
            {fmt.amount(account.balanceMinor, { currency: account.currency })}
          </span>
        )}
      </span>
    </Link>
  );
}

/** A Holder's Pension assets, then the Life policies, each kind's closed ones after its others. */
function HolderAssets({ holder, fmt }: { holder: HolderPension; fmt: Formatter }) {
  return (
    <>
      <AssetRows
        items={holder.pensionAssets.map((pensionAsset) => ({
          ...pensionAsset,
          href: pensionAssetPath(pensionAsset.id),
          detail: PENSION_ASSET_TYPE_LABELS[pensionAsset.type],
        }))}
        valueLabel="Before tax"
        closedTitle="Closed Pension assets"
        fmt={fmt}
      />
      <AssetRows
        items={holder.lifePolicies.map((lifePolicy) => ({
          ...lifePolicy,
          href: lifePolicyPath(lifePolicy.id),
          detail: `Life policy, ${tiedTo3aLabel(lifePolicy.isTiedTo3a)}`,
        }))}
        valueLabel="Surrender value"
        closedTitle="Closed Life policies"
        fmt={fmt}
      />
    </>
  );
}

/** What a Holder has, and in its head the Edit button, whose drawer renames and deletes it. */
export function HolderSection({ holder, fmt }: { holder: HolderPension; fmt: Formatter }) {
  const { accounts, pensionAssets, lifePolicies } = holder;
  const target = { kind: 'holder', itemId: holder.id } as const;
  const isEmpty = accounts.length + pensionAssets.length + lifePolicies.length === 0;
  return (
    <GroupSection
      id={`holder-${holder.id}`}
      title={holder.name}
      group={holder}
      fmt={fmt}
      note={
        isEmpty
          ? 'Nothing yet. Add a Pension asset or a Life policy, or choose this Holder in the settings of a 3a Account.'
          : undefined
      }
      assets={<HolderAssets holder={holder} fmt={fmt} />}
      action={
        <EditButton {...target} label={`Edit ${holder.name}`}>
          Edit
        </EditButton>
      }
    >
      <EditDrawer
        {...target}
        title="Edit Holder"
        deletion={<DeleteHolderButton holder={{ id: holder.id, name: holder.name }} />}
      >
        <EditHolderForm holder={{ id: holder.id, name: holder.name }} />
      </EditDrawer>
    </GroupSection>
  );
}

/** The 3a Accounts naming no Holder, so none is hidden. */
export function NoHolderSection({ group, fmt }: { group: PensionGroup; fmt: Formatter }) {
  return (
    <GroupSection
      id="no-holder"
      title="No holder"
      group={group}
      fmt={fmt}
      note="Choose a Holder in the settings of each Account."
    />
  );
}

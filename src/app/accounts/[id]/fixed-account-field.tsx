/** An Account an Add drawer form can create its item on. */
export interface AccountChoice {
  id: string;
  name: string;
  currency: string;
}

/**
 * The Account an item is added to on the Account's own page: stated as text, not a field, so it
 * can't end up on another Account and doesn't look editable; submitted as `accountId`.
 */
export function FixedAccountField({ account }: { account: AccountChoice }) {
  return (
    <div className="flex flex-col gap-1 text-sm">
      <span className="font-medium">Account</span>
      <span className="text-ink-soft">{account.name}</span>
      <input type="hidden" name="accountId" value={account.id} />
    </div>
  );
}

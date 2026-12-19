import { TextField } from '@/components/form';

/** An Account an Add drawer form can create its item on. */
export interface AccountChoice {
  id: string;
  name: string;
  currency: string;
}

/**
 * The Account an item is added to on the Account's own page: shown read-only, so it can't end up
 * on another Account, and submitted as `accountId`.
 */
export function FixedAccountField({ account }: { account: AccountChoice }) {
  return (
    <>
      <TextField label="Account" value={account.name} readOnly />
      <input type="hidden" name="accountId" value={account.id} />
    </>
  );
}

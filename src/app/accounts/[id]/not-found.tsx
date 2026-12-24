import { PageHeader } from '@/components/page-header';
import Link from 'next/link';
import { SECONDARY_BUTTON_CLASS } from '@/components/surface';

/** An Account that doesn't exist, or a record of one (an Import, a Manual transaction) that is gone. */
export default function AccountNotFound() {
  return (
    <section className="flex flex-col gap-4">
      <PageHeader title="Not found" />
      <p className="text-sm text-muted">
        This Account, or the record of it you opened, doesn&apos;t exist. It may have been deleted,
        or the link may be out of date.
      </p>
      <Link href="/accounts" className={`${SECONDARY_BUTTON_CLASS} self-start`}>
        Go to Accounts
      </Link>
    </section>
  );
}

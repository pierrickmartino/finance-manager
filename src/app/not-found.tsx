import Link from 'next/link';
import { PAGE_TITLE_CLASS, SECONDARY_BUTTON_CLASS } from '@/components/surface';

/**
 * An unknown address, or a record that no longer exists (an Account, a Transaction, a Rule…),
 * inside the app shell so the navigation still works.
 */
export default function NotFound() {
  return (
    <section className="flex flex-col gap-4">
      <h1 className={PAGE_TITLE_CLASS}>Not found</h1>
      <p className="text-sm text-muted">
        Nothing is at this address. It may have been deleted, or the link may be out of date.
      </p>
      <Link href="/analytics" className={`${SECONDARY_BUTTON_CLASS} self-start`}>
        Go to Analytics
      </Link>
    </section>
  );
}

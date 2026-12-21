import Link from 'next/link';
import { NAV_FORWARD } from '@/components/nav-transition';
import { STEP_LINK_CLASS } from '@/components/surface';
import { PENSION_PATH } from '@/lib/pension/links';

/**
 * The line under the Accounts page's total opening the Pension page, which has no navigation item
 * of its own (ADR-0047). It shows even while nothing is recorded, so the first Holder can be
 * added; a page narrowed to one kind leaves it out.
 */
export function PensionLine() {
  return (
    <p>
      <Link href={PENSION_PATH} transitionTypes={NAV_FORWARD} className={STEP_LINK_CLASS}>
        Pension <span aria-hidden="true">→</span>
      </Link>
    </p>
  );
}

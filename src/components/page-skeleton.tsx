'use client';

import { usePathname } from 'next/navigation';
import { NAV_LINKS } from './app-shell/navigation';
import { PageHeader } from './page-header';
import { PLACEHOLDER_CLASS } from './surface';

/**
 * A page the moment it is opened, before its data arrives (each route's `loading.tsx`): its header
 * where it will stand, with its name when the app's navigation knows it, over one quiet block.
 */
export function PageSkeleton() {
  const pathname = usePathname();
  const name = NAV_LINKS.find(({ href }) => href === pathname)?.label;
  return (
    <section aria-label={`Loading ${name ?? 'the page'}`} aria-busy="true">
      <div className="flex flex-col gap-6">
        <PageHeader
          isLoading
          title={name ?? <span className={`${PLACEHOLDER_CLASS} block h-7 w-48 max-w-full`} />}
        />
        <div className={`${PLACEHOLDER_CLASS} h-[50dvh] w-full`} />
      </div>
    </section>
  );
}

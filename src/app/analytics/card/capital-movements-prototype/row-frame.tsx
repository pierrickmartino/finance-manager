import Link from 'next/link';
import type { ReactNode } from 'react';

interface RowFrameProps {
  href: string | null;
  label: string;
  className: string;
  children: ReactNode;
}

/** PROTOTYPE, throwaway. A row that opens its Transactions, or plain text when it has none now. */
export function RowFrame({ href, label, className, children }: RowFrameProps) {
  if (href)
    return (
      <Link href={href} title={label} aria-label={label} className={`${className} hover:bg-sunken`}>
        {children}
      </Link>
    );
  return (
    <div title={label} className={`${className} text-muted`}>
      {children}
    </div>
  );
}

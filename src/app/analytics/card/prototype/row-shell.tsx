/* PROTOTYPE, throwaway. */
import Link from 'next/link';
import type { ReactNode } from 'react';
import type { ThenAndNow } from './then-and-now';

interface RowShellProps {
  part: ThenAndNow;
  label: string;
  className: string;
  children: ReactNode;
}

/** A row that opens its Transactions when it has any now. */
export function RowShell({ part, label, className, children }: RowShellProps) {
  const look = `rounded-md px-2 text-sm hover:bg-sunken ${className}`;
  return part.href ? (
    <Link href={part.href} title={part.fullName} aria-label={label} className={look}>
      {children}
    </Link>
  ) : (
    <div title={part.fullName} className={look}>
      {children}
    </div>
  );
}

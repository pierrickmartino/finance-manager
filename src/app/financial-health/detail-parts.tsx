import Link from 'next/link';
import type { ReactElement, ReactNode } from 'react';
import { GROUP_LABEL_CLASS, TEXT_LINK_CLASS } from '@/components/surface';
import type { DataConfidence, HealthLink } from '@/lib/financial-health/indicator';
import { CONFIDENCE_WORDS } from '@/lib/financial-health/words';
import type { Formatter } from '@/lib/format';
import { ReasonText } from './figure';

/** What an opened indicator and an opened Financial insight both say, drawn alike. */

export type PartHeading = 'h3' | 'h4' | 'h5';

interface PartProps {
  title: string;
  /** Its title's level, under that of what it explains; h3 unless said. */
  heading?: PartHeading;
  children: ReactNode;
}

export function Part({ title, heading: Heading = 'h3', children }: PartProps): ReactElement {
  return (
    <div className="flex flex-col gap-1">
      <Heading className={GROUP_LABEL_CLASS}>{title}</Heading>
      {children}
    </div>
  );
}

export function InlineLink({ href, label }: HealthLink): ReactElement {
  return (
    <>
      {' '}
      <Link href={href} className={`touch-target ${TEXT_LINK_CLASS}`}>
        {label}
      </Link>
    </>
  );
}

/** Data confidence in words, with each reason and where it is fixed. */
export function ConfidencePart({
  title = 'Data confidence',
  confidence: { level, reasons, note },
  heading,
  fmt,
}: {
  /** Said of something else than the figure's value: its change. */
  title?: string;
  confidence: DataConfidence;
  heading?: PartHeading;
  fmt: Formatter;
}): ReactElement {
  return (
    <Part title={title} heading={heading}>
      <p>{CONFIDENCE_WORDS[level]}</p>
      {[...reasons, ...(note ? [note] : [])].map((reason) => (
        // Two Accounts can share a name, at different Banks.
        <p key={`${reason.text} ${reason.link?.href ?? ''}`}>
          <ReasonText reason={reason} fmt={fmt} />
          {reason.link && <InlineLink {...reason.link} />}
        </p>
      ))}
    </Part>
  );
}

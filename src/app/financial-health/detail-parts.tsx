import Link from 'next/link';
import type { ReactElement, ReactNode } from 'react';
import { GROUP_LABEL_CLASS, TEXT_LINK_CLASS } from '@/components/surface';
import { countSubjects, type DataReason, splitReasons } from '@/lib/financial-health/data-doubts';
import type {
  ConfidenceReason,
  DataConfidence,
  HealthLink,
} from '@/lib/financial-health/indicator';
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

function Reason({ reason, fmt }: { reason: ConfidenceReason; fmt: Formatter }): ReactElement {
  return (
    <p>
      <ReasonText reason={reason} fmt={fmt} />
      {reason.link && <InlineLink {...reason.link} />}
    </p>
  );
}

/** Two Accounts can share a name, at different Banks. */
const reasonKey = ({ text, link }: ConfidenceReason): string => `${text} ${link?.href ?? ''}`;

/** The reasons about the data: a single one as it is, several folded under what they are about. */
function DataReasons({ reasons, fmt }: { reasons: readonly DataReason[]; fmt: Formatter }) {
  const lines = reasons.map((reason) => (
    <Reason key={reasonKey(reason)} reason={reason} fmt={fmt} />
  ));
  if (reasons.length < 2) return <>{lines}</>;
  return (
    <details>
      <summary className="touch-target cursor-pointer text-muted">
        {countSubjects(reasons.map(({ about }) => about))} in doubt
      </summary>
      <div className="mt-2 flex flex-col gap-1">{lines}</div>
    </details>
  );
}

/**
 * Data confidence in words, with each reason and where it is fixed. A figure's own reasons always
 * show; those about the data, alike under most figures, fold (ADR-0063).
 */
export function ConfidencePart({
  title = 'Data confidence',
  confidence,
  heading,
  fmt,
  children,
}: {
  /** Said of something else than the figure's value: its change. */
  title?: string;
  confidence: DataConfidence;
  heading?: PartHeading;
  fmt: Formatter;
  /** Said last: where its other reasons are. */
  children?: ReactNode;
}): ReactElement {
  const { own, data } = splitReasons(confidence);
  return (
    <Part title={title} heading={heading}>
      <p>{CONFIDENCE_WORDS[confidence.level]}</p>
      {own.map((reason) => (
        <Reason key={reasonKey(reason)} reason={reason} fmt={fmt} />
      ))}
      <DataReasons reasons={data} fmt={fmt} />
      {children}
    </Part>
  );
}

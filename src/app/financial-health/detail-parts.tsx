import Link from 'next/link';
import type { ReactElement, ReactNode } from 'react';
import { GROUP_LABEL_CLASS, TEXT_LINK_CLASS } from '@/components/surface';
import { ownReasons } from '@/lib/financial-health/data-doubts';
import type { DataConfidence, HealthLink } from '@/lib/financial-health/indicator';
import { CONFIDENCE_WORDS } from '@/lib/financial-health/words';
import type { Formatter } from '@/lib/format';
import { ReasonText } from './figure';

/** What an opened indicator and an opened Financial insight both say, drawn alike. */

interface PartProps {
  title: string;
  children: ReactNode;
}

export function Part({ title, children }: PartProps): ReactElement {
  return (
    <div className="flex flex-col gap-1">
      <h3 className={GROUP_LABEL_CLASS}>{title}</h3>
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

/**
 * Data confidence in words, with the figure's own reasons and where they are fixed. The data in
 * doubt is told once, over the register (`DataDoubts`).
 */
export function ConfidencePart({
  title = 'Data confidence',
  confidence,
  fmt,
}: {
  /** Said of something else than the figure's value: its change. */
  title?: string;
  confidence: DataConfidence;
  fmt: Formatter;
}): ReactElement {
  return (
    <Part title={title}>
      <p>{CONFIDENCE_WORDS[confidence.level]}</p>
      {ownReasons(confidence).map((reason) => (
        <p key={reason.text}>
          <ReasonText reason={reason} fmt={fmt} />
          {reason.link && <InlineLink {...reason.link} />}
        </p>
      ))}
    </Part>
  );
}

import type { ReactElement } from 'react';
import { type DataDoubt, doubtsInWords } from '@/lib/financial-health/data-doubts';
import { plural } from '@/lib/reporting/drill-summary';
import { InlineLink } from './detail-parts';

function Doubt({ doubt }: { doubt: DataDoubt }): ReactElement {
  const { subject, problems, links, affected } = doubt;
  return (
    <li className="max-w-prose py-2">
      <span className="font-medium">{subject.name}</span> {problems.join('; ')}.{' '}
      <span className="text-muted">
        Affects {affected === 0 ? 'Financial insights alone' : plural(affected, 'figure')}.
      </span>
      {links.map((link) => (
        <InlineLink key={link.href} {...link} />
      ))}
    </li>
  );
}

/**
 * What to fix for the page's figures to be Complete, folded into one line over the register
 * (ADR-0063); nothing when no data is in doubt.
 */
export function DataDoubts({ doubts }: { doubts: readonly DataDoubt[] }): ReactElement | null {
  if (doubts.length === 0) return null;
  return (
    <section aria-label="Data confidence" className="text-sm">
      <details>
        <summary className="touch-target cursor-pointer text-muted">
          <span className="font-medium text-ink">Data confidence</span> {doubtsInWords(doubts)}
        </summary>
        <ul aria-label="Data in doubt" className="mt-2 flex flex-col divide-y divide-rule">
          {doubts.map((doubt) => (
            <Doubt key={doubt.key} doubt={doubt} />
          ))}
        </ul>
      </details>
    </section>
  );
}

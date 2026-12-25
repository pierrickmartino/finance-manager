import Link from 'next/link';
import type { ReactElement } from 'react';
import { SECTION_TITLE_CLASS, TEXT_LINK_CLASS, WARNING_NOTICE_CLASS } from '@/components/surface';
import type { Formatter } from '@/lib/format';
import { describeTaxProblem } from '@/lib/tax/problems';
import type { TaxProblem } from '@/server/services/tax';

interface ProblemsSectionProps {
  problems: readonly TaxProblem[];
  fmt: Formatter;
}

/** What is incomplete in the Tax year, each with the way to where it is fixed. */
export function ProblemsSection({ problems, fmt }: ProblemsSectionProps): ReactElement {
  return (
    <section aria-labelledby="problems" className="flex flex-col gap-3">
      <h2 id="problems" className={SECTION_TITLE_CLASS}>
        What is incomplete
      </h2>
      {problems.length === 0 ? (
        <p className="text-sm text-muted">Nothing is incomplete in this Tax year.</p>
      ) : (
        <div className={WARNING_NOTICE_CLASS}>
          <ul className="flex list-disc flex-col gap-1 pl-5">
            {problems.map((problem, index) => (
              <ProblemItem key={index} id={`problem-${index}`} problem={problem} fmt={fmt} />
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}

function ProblemItem({ id, problem, fmt }: { id: string; problem: TaxProblem; fmt: Formatter }) {
  const { text, fix } = describeTaxProblem(problem, fmt);
  return (
    <li className="break-words">
      <span id={id}>{text}</span>{' '}
      <Link href={fix.href} aria-describedby={id} className={`font-medium ${TEXT_LINK_CLASS}`}>
        {fix.label}
      </Link>
    </li>
  );
}

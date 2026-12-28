'use client';

import Link from 'next/link';
import { useId, useState, type ReactElement, type ReactNode } from 'react';
import { FigureLink } from '@/app/analytics/card/figure-link';
import { Icon } from '@/components/app-shell/icon';
import {
  DATA_CELL_CLASS,
  DATA_NUMBER_CLASS,
  DATA_PHONE_LINE_CLASS,
  DATA_WIDE_CLASS,
} from '@/components/data-table';
import { Fact, Facts } from '@/components/facts';
import { useFormatter } from '@/components/formatter-provider';
import { BADGE_CLASS, GROUP_LABEL_CLASS, TEXT_LINK_CLASS } from '@/components/surface';
import type { DataConfidence, FinancialIndicator } from '@/lib/financial-health/indicator';
import { reasonWords, referenceWords, valueWords } from '@/lib/financial-health/words';
import { IndicatorChangeLine, IndicatorFigure } from './indicator-figures';

/** How many columns the indicators' table has: its details span them all. */
const COLUMN_COUNT = 3;

const CONFIDENCE_WORDS: Record<DataConfidence['level'], string> = {
  complete: 'Complete',
  partial: 'Partial',
  unavailable: 'Unavailable',
};

/**
 * One Financial indicator: its name with the days it reads, its value and its change. Its name is
 * a button that opens, under the row, how it is worked out. A closed row says its Data confidence
 * only when it is not Complete: Partial as a badge, Unavailable in the value's place.
 */
export function IndicatorRow({ indicator }: { indicator: FinancialIndicator }): ReactElement {
  const [isOpen, setIsOpen] = useState(false);
  const detailsId = useId();
  const fmt = useFormatter();
  const { label, reference, confidence } = indicator;
  return (
    <>
      <tr className={isOpen ? 'border-b-0' : ''}>
        <th scope="row" className={`${DATA_CELL_CLASS} w-full font-normal`}>
          <button
            type="button"
            aria-expanded={isOpen}
            aria-controls={isOpen ? detailsId : undefined}
            onClick={() => setIsOpen(!isOpen)}
            className="touch-target flex w-full items-start gap-2 rounded-md text-left"
          >
            <Icon
              name="expand"
              className={`mt-0.5 size-4 shrink-0 text-muted transition-transform motion-reduce:transition-none ${isOpen ? 'rotate-90' : ''}`}
            />
            <span className="min-w-0">
              <span className="font-medium">{label}</span>
              {confidence.level === 'partial' && (
                <>
                  {' '}
                  <span className={`${BADGE_CLASS.warning} ml-1`}>{CONFIDENCE_WORDS.partial}</span>
                </>
              )}
              <span className="block text-xs text-muted">
                {referenceWords(reference, fmt).name}
              </span>
            </span>
          </button>
          <div className={`${DATA_PHONE_LINE_CLASS} mt-1 pl-6`}>
            <IndicatorChangeLine indicator={indicator} fmt={fmt} />
          </div>
        </th>
        <td className={`${DATA_NUMBER_CLASS} font-medium`}>
          <IndicatorFigure indicator={indicator} fmt={fmt} />
        </td>
        <td className={`${DATA_NUMBER_CLASS} ${DATA_WIDE_CLASS} min-w-72 whitespace-normal!`}>
          <IndicatorChangeLine indicator={indicator} fmt={fmt} />
        </td>
      </tr>
      {isOpen && (
        <tr id={detailsId}>
          <td colSpan={COLUMN_COUNT} className="px-3 pt-1 pb-4 sm:pl-9">
            <IndicatorDetails indicator={indicator} />
          </td>
        </tr>
      )}
    </>
  );
}

function Part({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1">
      <h3 className={GROUP_LABEL_CLASS}>{title}</h3>
      {children}
    </div>
  );
}

/** What an opened row says: the formula, its inputs, the dates, the confidence and the limits. */
function IndicatorDetails({ indicator }: { indicator: FinancialIndicator }) {
  const fmt = useFormatter();
  const { label, description, calculation, reference, confidence, links } = indicator;
  return (
    <div role="group" aria-label={`How ${label} is worked out`} className="flex flex-col gap-4">
      <p className="text-ink-soft">{description}</p>
      <Part title="Formula">
        <p>{calculation.formula}</p>
      </Part>
      <Facts label="Inputs">
        {calculation.inputs.map((input) => (
          <Fact key={input.label} label={input.label}>
            {input.value === null ? (
              'Unavailable'
            ) : (
              <FigureLink href={input.href ?? null}>{valueWords(input.value, fmt)}</FigureLink>
            )}
          </Fact>
        ))}
      </Facts>
      <Part title="Dates">
        <p className="tabular-nums">{referenceWords(reference, fmt).dates}</p>
      </Part>
      <Part title="Data confidence">
        <p>{CONFIDENCE_WORDS[confidence.level]}</p>
        {[...confidence.reasons, ...(confidence.note ? [confidence.note] : [])].map((reason) => (
          // Two Accounts can share a name, at different Banks.
          <p key={`${reason.text} ${reason.link?.href ?? ''}`}>
            {reasonWords(reason, fmt)}
            {reason.link && <InlineLink {...reason.link} />}
          </p>
        ))}
      </Part>
      <Part title="Limits">
        <ul className="flex flex-col gap-1">
          {calculation.limits.map((limit) => (
            <li key={limit}>{limit}</li>
          ))}
        </ul>
      </Part>
      {links.length > 0 && (
        <p className="flex flex-wrap gap-x-4 gap-y-2">
          {links.map((link) => (
            <InlineLink key={link.href} {...link} />
          ))}
        </p>
      )}
    </div>
  );
}

function InlineLink({ href, label }: { href: string; label: string }) {
  return (
    <>
      {' '}
      <Link href={href} className={`touch-target ${TEXT_LINK_CLASS}`}>
        {label}
      </Link>
    </>
  );
}

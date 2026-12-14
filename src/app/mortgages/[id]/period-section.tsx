import { FigureLink } from '@/app/analytics/card/figure-link';
import {
  CARD_CLASS,
  GROUP_LABEL_CLASS,
  KEY_FIGURE_AMOUNT_CLASS,
  SECTION_TITLE_CLASS,
} from '@/components/surface';
import { presetLabel } from '@/lib/analytics/period';
import type { Formatter } from '@/lib/format';
import { BASE_CURRENCY } from '@/server/services/fx/constants';
import type { MortgagePeriod } from '@/server/services/mortgages';
import { mortgageDrillHref } from '../view';

const CELL = 'px-3 py-2 text-left font-medium';
const NUMBER_CELL = 'px-3 py-2 text-right tabular-nums';

interface PeriodSectionProps {
  period: MortgagePeriod;
  fmt: Formatter;
}

/**
 * The Mortgage over the page's Period (GLOSSARY: Mortgage page): the Principal repayments in
 * total and per Tranche, each figure opening its Drill-down.
 */
export function PeriodSection({ period, fmt }: PeriodSectionProps) {
  const { id, preset, from, to, principalRepayments } = period;
  const drill = (trancheId?: string) =>
    mortgageDrillHref(id, { period: preset, figure: 'principalRepayments', trancheId });

  return (
    <section aria-labelledby="over-period" className="flex flex-col gap-3">
      <div className="flex flex-col gap-1">
        <h2 id="over-period" className={SECTION_TITLE_CLASS}>
          {presetLabel(preset, to)}
        </h2>
        <p className="text-sm text-muted tabular-nums">
          {fmt.date(from)} – {fmt.date(to)}
        </p>
      </div>

      <div role="group" aria-labelledby="principal-repayments" className="flex flex-col gap-1">
        <span id="principal-repayments" className={GROUP_LABEL_CLASS}>
          Principal repayments
        </span>
        <span className={KEY_FIGURE_AMOUNT_CLASS}>
          {principalRepayments.chfAmountMinor === null ? (
            <span className="text-muted">—</span>
          ) : (
            <FigureLink href={drill()}>
              {fmt.amount(principalRepayments.chfAmountMinor, { currency: BASE_CURRENCY })}
            </FigureLink>
          )}
        </span>
        {principalRepayments.chfAmountMinor === null && (
          <span className="text-sm text-muted">
            No FX rate yet to convert every repayment to {BASE_CURRENCY}.
          </span>
        )}
      </div>

      {period.tranches.length > 0 && (
        <div className={`${CARD_CLASS} overflow-x-auto`}>
          <table aria-label="Tranches over the Period" className="w-full text-sm">
            <thead className="border-b border-rule text-muted">
              <tr>
                <th className={CELL}>Tranche</th>
                <th className={`${CELL} text-right`}>Principal repayments</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-rule">
              {period.tranches.map((tranche) => (
                <tr key={tranche.accountId}>
                  <td className="px-3 py-2 font-medium">{tranche.accountName}</td>
                  <td className={NUMBER_CELL}>
                    <FigureLink href={drill(tranche.accountId)}>
                      {fmt.amount(tranche.principalRepayments.amountMinor, {
                        currency: tranche.currency,
                      })}
                    </FigureLink>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

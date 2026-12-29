import type { ReactElement } from 'react';
import { GROUP_LABEL_CLASS } from '@/components/surface';
import type { ConfidenceReason, FinancialHealth } from '@/lib/financial-health/indicator';
import type { RuleNotChecked } from '@/lib/financial-health/insight';
import type { Formatter } from '@/lib/format';
import { InlineLink } from './detail-parts';
import { ReasonText } from './figure';

/** The rules a same reason kept from being checked, told once. */
function byReason(notChecked: readonly RuleNotChecked[]) {
  const reasons = [...new Set(notChecked.map(({ reason }) => reason.text))];
  return reasons.map((text): { reason: ConfidenceReason; titles: string } => {
    const rules = notChecked.filter(({ reason }) => reason.text === text);
    return { reason: rules[0]!.reason, titles: rules.map(({ title }) => title).join(', ') };
  });
}

function NotChecked({ rules, fmt }: { rules: readonly RuleNotChecked[]; fmt: Formatter }) {
  return (
    <div className="flex flex-col gap-2 text-sm">
      <h2 className={GROUP_LABEL_CLASS}>Rules not checked</h2>
      <ul aria-label="Rules not checked" className="flex flex-col gap-2">
        {byReason(rules).map(({ reason, titles }) => (
          <li key={reason.text} className="max-w-prose">
            {titles}.{' '}
            <span className="text-muted">
              <ReasonText reason={reason} fmt={fmt} />
            </span>
            {reason.link && <InlineLink {...reason.link} />}
          </li>
        ))}
      </ul>
    </div>
  );
}

/** The page's foot: the rules not checked, then what its rules are and are not. */
export function RulesNote({
  health: { notChecked, thresholdsVersion },
  fmt,
}: {
  health: FinancialHealth;
  fmt: Formatter;
}): ReactElement {
  return (
    <section
      aria-label="Rules of Financial health"
      className="flex flex-col gap-6 border-t border-rule pt-4"
    >
      {notChecked.length > 0 && <NotChecked rules={notChecked} fmt={fmt} />}
      <p className="max-w-prose text-xs text-muted">
        Fixed rules read the Financial indicators. Their thresholds, version {thresholdsVersion},
        are heuristics of this app, not financial standards. Financial health says what the figures
        of Analytics mean. It gives no advice and no overall score.
      </p>
    </section>
  );
}

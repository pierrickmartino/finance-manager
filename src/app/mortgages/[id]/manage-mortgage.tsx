import { GROUP_LABEL_CLASS, SMALL_BUTTON_CLASS } from '@/components/surface';
import type {
  MortgageSummary,
  PledgeCandidate,
  TrancheCandidate,
} from '@/server/services/mortgages';
import {
  AddTrancheForm,
  EditTrancheTermsForm,
  PledgeForm,
  RenameMortgageForm,
} from '../mortgage-forms';

interface ManageMortgageProps {
  summary: MortgageSummary;
  trancheCandidates: readonly TrancheCandidate[];
  pledgeCandidates: readonly PledgeCandidate[];
}

/**
 * Every form of the Mortgage page, folded away at its foot so the figures lead: each Tranche's
 * terms (opened one at a time), adding a Tranche, pledging a 3a Account and renaming.
 */
export function ManageMortgage({
  summary,
  trancheCandidates,
  pledgeCandidates,
}: ManageMortgageProps) {
  return (
    <details id="manage" className="group border-t border-rule pt-4">
      <summary
        className={`${SMALL_BUTTON_CLASS} inline-block cursor-pointer list-none group-open:bg-sunken`}
      >
        Manage this Mortgage
      </summary>
      <div className="mt-5 grid max-w-5xl items-start gap-10 lg:grid-cols-2">
        <div className="flex flex-col gap-4">
          {summary.tranches.length > 0 && (
            <div className="flex flex-col gap-2">
              <h3 className={GROUP_LABEL_CLASS}>Tranche terms</h3>
              {summary.tranches.map((tranche) => (
                <details key={tranche.id} className="border-b border-rule pb-2">
                  <summary className="cursor-pointer py-1 text-sm font-medium">
                    Edit {tranche.name} terms
                  </summary>
                  <div className="mt-3">
                    <EditTrancheTermsForm mortgageId={summary.id} tranche={tranche} />
                  </div>
                </details>
              ))}
            </div>
          )}
          <section aria-labelledby="add-tranche" className="flex flex-col gap-2">
            <h3 id="add-tranche" className={GROUP_LABEL_CLASS}>
              Add a Tranche
            </h3>
            <AddTrancheForm
              mortgageId={summary.id}
              candidates={trancheCandidates}
              tranches={summary.tranches}
            />
          </section>
        </div>
        <div className="flex flex-col gap-4">
          <section aria-labelledby="pledge" className="flex flex-col gap-2">
            <h3 id="pledge" className={GROUP_LABEL_CLASS}>
              Pledge a 3a Account
            </h3>
            <PledgeForm mortgageId={summary.id} candidates={pledgeCandidates} />
          </section>
          <section aria-labelledby="rename" className="flex flex-col gap-2">
            <h3 id="rename" className={GROUP_LABEL_CLASS}>
              Rename
            </h3>
            <RenameMortgageForm mortgage={{ id: summary.id, name: summary.name }} />
          </section>
        </div>
      </div>
    </details>
  );
}

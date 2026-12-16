import { GROUP_LABEL_CLASS } from '@/components/surface';
import type {
  MortgageSummary,
  PledgeCandidate,
  TrancheCandidate,
} from '@/server/services/mortgages';
import type { RealEstate } from '@/server/services/real-estate';
import {
  AddTrancheForm,
  ChangeRealEstateForm,
  DeleteTrancheButton,
  EditTrancheTermsForm,
  PledgeForm,
  RenameMortgageForm,
} from '../mortgage-forms';
import { ManageFold } from './manage-fold';

interface ManageMortgageProps {
  summary: MortgageSummary;
  trancheCandidates: readonly TrancheCandidate[];
  pledgeCandidates: readonly PledgeCandidate[];
  realEstate: readonly RealEstate[];
}

/**
 * Every form of the Mortgage page, folded away at its foot so the figures lead (open on arrival while there is no Tranche): each Tranche's
 * terms (opened one at a time), adding a Tranche, pledging a 3a Account, choosing the Real Estate
 * it is secured on and renaming. Also open on arrival while it names no Real Estate.
 */
export function ManageMortgage({
  summary,
  trancheCandidates,
  pledgeCandidates,
  realEstate,
}: ManageMortgageProps) {
  return (
    <ManageFold isOpenAtFirst={summary.tranches.length === 0 || summary.realEstate === null}>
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
                  <div className="mt-3 flex flex-col gap-4">
                    <EditTrancheTermsForm mortgageId={summary.id} tranche={tranche} />
                    <DeleteTrancheButton mortgageId={summary.id} tranche={tranche} />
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
          <section
            aria-labelledby="real-estate-of-mortgage"
            className="flex scroll-mt-4 flex-col gap-2"
          >
            <h3 id="real-estate-of-mortgage" className={GROUP_LABEL_CLASS}>
              Real Estate
            </h3>
            <ChangeRealEstateForm
              mortgageId={summary.id}
              currentId={summary.realEstate?.id ?? null}
              realEstate={realEstate}
            />
          </section>
          <section aria-labelledby="rename" className="flex flex-col gap-2">
            <h3 id="rename" className={GROUP_LABEL_CLASS}>
              Rename
            </h3>
            <RenameMortgageForm mortgage={{ id: summary.id, name: summary.name }} />
          </section>
        </div>
      </div>
    </ManageFold>
  );
}

import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { AddButton } from '@/components/add-button';
import { AddDrawer } from '@/components/add-drawer';
import { RecordDatedValueForm } from '@/components/dated-values/dated-value-forms';
import { DatedValuesSection } from '@/components/dated-values/dated-values-section';
import { NAV_BACK, NavTransition } from '@/components/nav-transition';
import { PAGE_TITLE_CLASS, SECTION_TITLE_CLASS } from '@/components/surface';
import { TitleRow } from '@/components/title-row';
import { BASE_CURRENCY } from '@/lib/currency';
import type { Formatter } from '@/lib/format';
import { PENSION_PATH } from '@/lib/pension/links';
import { tiedTo3aLabel } from '@/lib/pension/types';
import { getServiceContext } from '@/server/app-context';
import { getFormatter } from '@/server/formatter';
import { loadDataStart } from '@/server/services/analytics/data-start';
import { NotFoundError } from '@/server/services/errors';
import { swissToday } from '@/server/services/fx/dates';
import { getLifePolicy, listHolders, type LifePolicyDetail } from '@/server/services/pension';
import {
  deleteLifePolicyAction,
  deleteLifePolicyValueAction,
  recordLifePolicyValueAction,
  updateLifePolicyValueAction,
} from '../../actions';
import { DeleteHeldAssetButton } from '../../held-asset-forms';
import { EditLifePolicyForm } from '../../life-policy-forms';
import { ValueToday } from '../../value-today';
import { SURRENDER_VALUE_NOUN } from '../../view';

export const metadata: Metadata = { title: 'Life policy · Finance Manager' };

async function loadLifePolicy(id: string): Promise<LifePolicyDetail> {
  try {
    return await getLifePolicy(await getServiceContext(), id, { date: swissToday() });
  } catch (error: unknown) {
    if (error instanceof NotFoundError) notFound();
    throw error;
  }
}

/**
 * A Life policy's page (ADR-0048), as a Pension asset's: its surrender value today with that
 * value's date, then every value, newest first, each with its change since the one before, to edit
 * and delete. A value is added from the Add button, in the Add drawer (`?add=life-policy-value`,
 * ADR-0046).
 */
export default async function LifePolicyPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ctx = await getServiceContext();
  const [lifePolicy, holders, { accountData }, fmt] = await Promise.all([
    loadLifePolicy(id),
    listHolders(ctx),
    loadDataStart(ctx),
    getFormatter(),
  ]);

  return (
    <NavTransition>
      <section className="flex flex-col gap-6">
        <header className="flex flex-col gap-1">
          <Link
            transitionTypes={NAV_BACK}
            href={PENSION_PATH}
            className="self-start text-sm text-muted hover:underline"
          >
            ← Pension
          </Link>
          <TitleRow
            aside={
              <AddButton choices={[{ kind: 'life-policy-value', item: SURRENDER_VALUE_NOUN }]} />
            }
          >
            <h1 className={PAGE_TITLE_CLASS}>{lifePolicy.name}</h1>
          </TitleRow>
          <p className="text-sm text-muted">
            Life policy, {tiedTo3aLabel(lifePolicy.isTiedTo3a)} · {lifePolicy.holderName}
          </p>
        </header>
        <ValueToday label="Surrender value today, before tax" asset={lifePolicy} fmt={fmt} />
        <DatedValuesSection
          noun={SURRENDER_VALUE_NOUN}
          values={lifePolicy.values}
          update={updateLifePolicyValueAction}
          remove={deleteLifePolicyValueAction}
          fmt={fmt}
        />
        <section aria-labelledby="manage" className="flex flex-col items-start gap-3">
          <h2 id="manage" className={SECTION_TITLE_CLASS}>
            Manage
          </h2>
          <EditLifePolicyForm lifePolicy={lifePolicy} holders={holders} />
          <DeleteHeldAssetButton
            item="Life policy"
            name={lifePolicy.name}
            noun={SURRENDER_VALUE_NOUN}
            action={deleteLifePolicyAction.bind(null, lifePolicy.id)}
          />
        </section>
        <AddDrawer
          kind="life-policy-value"
          title={`Add ${SURRENDER_VALUE_NOUN}`}
          description={`What ${lifePolicy.name} would pay if surrendered on a date, in ${BASE_CURRENCY} before tax.`}
        >
          <RecordDatedValueForm
            noun={SURRENDER_VALUE_NOUN}
            asset={{ label: 'Life policy', name: lifePolicy.name }}
            action={recordLifePolicyValueAction.bind(null, lifePolicy.id)}
            dateHint={firstDateHint(lifePolicy, accountData, fmt)}
            hint="The surrender value from its certificate, never the insured sum. Zero closes it and keeps its history."
          />
        </AddDrawer>
      </section>
    </NavTransition>
  );
}

/**
 * Suggests dating the first value from when the records start, so that a policy held before then
 * does not read as a gain later on (ADR-0048). Nothing once it has a value, or with no records.
 */
function firstDateHint(
  { values }: LifePolicyDetail,
  recordsStart: string | null,
  fmt: Formatter,
): string | undefined {
  if (values.length > 0 || recordsStart === null) return undefined;
  return `Start with its surrender value on ${fmt.date(recordsStart)}, when your records start.`;
}

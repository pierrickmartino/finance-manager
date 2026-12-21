import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { AddButton } from '@/components/add-button';
import { AddDrawer } from '@/components/add-drawer';
import { RecordDatedValueForm } from '@/components/dated-values/dated-value-forms';
import { DatedValuesSection } from '@/components/dated-values/dated-values-section';
import { NAV_BACK, NavTransition } from '@/components/nav-transition';
import {
  BADGE_CLASS,
  GROUP_LABEL_CLASS,
  HEADLINE_AMOUNT_CLASS,
  PAGE_TITLE_CLASS,
  SECTION_TITLE_CLASS,
} from '@/components/surface';
import { TitleRow } from '@/components/title-row';
import { BASE_CURRENCY } from '@/lib/currency';
import type { Formatter } from '@/lib/format';
import { PENSION_PATH } from '@/lib/pension/links';
import { PENSION_ASSET_TYPE_LABELS } from '@/lib/pension/types';
import { getServiceContext } from '@/server/app-context';
import { getFormatter } from '@/server/formatter';
import { NotFoundError } from '@/server/services/errors';
import { swissToday } from '@/server/services/fx/dates';
import { getPensionAsset, listHolders, type PensionAssetDetail } from '@/server/services/pension';
import {
  deletePensionAssetValueAction,
  recordPensionAssetValueAction,
  updatePensionAssetValueAction,
} from '../../actions';
import { DeletePensionAssetButton, EditPensionAssetForm } from '../../pension-asset-forms';
import { PENSION_VALUE_NOUN } from '../../view';

export const metadata: Metadata = { title: 'Pension asset · Finance Manager' };

async function loadPensionAsset(id: string): Promise<PensionAssetDetail> {
  try {
    return await getPensionAsset(await getServiceContext(), id, { date: swissToday() });
  } catch (error: unknown) {
    if (error instanceof NotFoundError) notFound();
    throw error;
  }
}

/**
 * A Pension asset's page (ADR-0047): its value today with that value's date, then every value,
 * newest first, each with its change since the one before, to edit and delete. A value is added
 * from the Add button, in the Add drawer (`?add=pension-asset-value`, ADR-0046).
 */
export default async function PensionAssetPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [pensionAsset, holders, fmt] = await Promise.all([
    loadPensionAsset(id),
    listHolders(await getServiceContext()),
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
              <AddButton choices={[{ kind: 'pension-asset-value', item: PENSION_VALUE_NOUN }]} />
            }
          >
            <h1 className={PAGE_TITLE_CLASS}>{pensionAsset.name}</h1>
          </TitleRow>
          <p className="text-sm text-muted">
            {PENSION_ASSET_TYPE_LABELS[pensionAsset.type]} · {pensionAsset.holderName}
          </p>
        </header>
        <ValueToday pensionAsset={pensionAsset} fmt={fmt} />
        <DatedValuesSection
          noun={PENSION_VALUE_NOUN}
          values={pensionAsset.values}
          update={updatePensionAssetValueAction}
          remove={deletePensionAssetValueAction}
          fmt={fmt}
        />
        <section aria-labelledby="manage" className="flex flex-col items-start gap-3">
          <h2 id="manage" className={SECTION_TITLE_CLASS}>
            Manage
          </h2>
          <EditPensionAssetForm pensionAsset={pensionAsset} holders={holders} />
          <DeletePensionAssetButton pensionAsset={pensionAsset} />
        </section>
        <AddDrawer
          kind="pension-asset-value"
          title={`Add ${PENSION_VALUE_NOUN}`}
          description={`What ${pensionAsset.name} is worth on a date, in ${BASE_CURRENCY} before tax.`}
        >
          <RecordDatedValueForm
            noun={PENSION_VALUE_NOUN}
            owner={{ label: 'Pension asset', name: pensionAsset.name }}
            action={recordPensionAssetValueAction.bind(null, pensionAsset.id)}
            hint="Before tax, from its certificate. Zero closes it and keeps its history."
          />
        </AddDrawer>
      </section>
    </NavTransition>
  );
}

interface ValueTodayProps {
  pensionAsset: PensionAssetDetail;
  fmt: Formatter;
}

/** What it is worth today: the latest value, with its date, as it holds until the next. */
function ValueToday({ pensionAsset, fmt }: ValueTodayProps) {
  const { valueMinor, valueDate, isClosed } = pensionAsset;
  return (
    <div role="group" aria-labelledby="value" className="flex flex-col gap-1">
      <span id="value" className={`${GROUP_LABEL_CLASS} flex items-center gap-2`}>
        Value today, before tax
        {isClosed && <span className={BADGE_CLASS.neutral}>Closed</span>}
      </span>
      <span className={HEADLINE_AMOUNT_CLASS}>
        {fmt.amount(valueMinor, { currency: BASE_CURRENCY })}
      </span>
      <span className="text-sm text-muted">
        {valueDate === null ? 'No value yet.' : `As of ${fmt.date(valueDate)}.`}
      </span>
    </div>
  );
}

import { OpeningPageLink } from '@/components/opening-page-link';
import { PageHeader } from '@/components/page-header';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { AddButton } from '@/components/add-button';
import { AddDrawer } from '@/components/add-drawer';
import { EditButton } from '@/components/edit-button';
import { EditDrawer } from '@/components/edit-drawer';
import { RecordDatedValueForm } from '@/components/dated-values/dated-value-forms';
import { DatedValuesSection } from '@/components/dated-values/dated-values-section';
import { NavTransition } from '@/components/nav-transition';
import { BASE_CURRENCY } from '@/lib/currency';
import { PENSION_ASSET_TYPE_LABELS } from '@/lib/pension/types';
import { getServiceContext } from '@/server/app-context';
import { getFormatter } from '@/server/formatter';
import { namedMetadata } from '@/server/page-metadata';
import { NotFoundError } from '@/server/services/errors';
import { swissToday } from '@/server/services/fx/dates';
import { getPensionAsset, listHolders, type PensionAssetDetail } from '@/server/services/pension';
import {
  deletePensionAssetAction,
  deletePensionAssetValueAction,
  recordPensionAssetValueAction,
  updatePensionAssetValueAction,
} from '../../actions';
import { DeleteHeldAssetButton } from '../../held-asset-forms';
import { EditPensionAssetForm } from '../../pension-asset-forms';
import { ValueToday } from '../../value-today';
import { PENSION_VALUE_NOUN } from '../../view';

interface PensionAssetPageProps {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export async function generateMetadata({ params }: PensionAssetPageProps): Promise<Metadata> {
  const { id } = await params;
  return namedMetadata(async () => {
    const pensionAsset = await getPensionAsset(await getServiceContext(), id, {
      date: swissToday(),
    });
    return pensionAsset.name;
  });
}

async function loadPensionAsset(id: string): Promise<PensionAssetDetail> {
  try {
    return await getPensionAsset(await getServiceContext(), id, { date: swissToday() });
  } catch (error: unknown) {
    if (error instanceof NotFoundError) notFound();
    throw error;
  }
}

/**
 * A Pension asset's page (ADR-0048): its value today with that value's date, then every value,
 * newest first, each with its change since the one before, to edit and delete. A value is added
 * from the Add button, in the Add drawer (`?add=pension-asset-value`, ADR-0046).
 */
export default async function PensionAssetPage({ params, searchParams }: PensionAssetPageProps) {
  const [{ id }, query] = await Promise.all([params, searchParams]);
  const [pensionAsset, holders, fmt] = await Promise.all([
    loadPensionAsset(id),
    listHolders(await getServiceContext()),
    getFormatter(),
  ]);

  return (
    <NavTransition>
      <section className="flex flex-col gap-6">
        <PageHeader
          title={pensionAsset.name}
          back={<OpeningPageLink params={query} />}
          context={
            <p>
              {PENSION_ASSET_TYPE_LABELS[pensionAsset.type]} · {pensionAsset.holderName}
            </p>
          }
          secondary={
            <EditButton kind="pension-asset" isInHeader label={`Edit ${pensionAsset.name}`}>
              Edit
            </EditButton>
          }
          primary={
            <AddButton choices={[{ kind: 'pension-asset-value', item: PENSION_VALUE_NOUN }]} />
          }
        />
        <ValueToday label="Value today, before tax" asset={pensionAsset} fmt={fmt} />
        <DatedValuesSection
          noun={PENSION_VALUE_NOUN}
          values={pensionAsset.values}
          update={updatePensionAssetValueAction}
          remove={deletePensionAssetValueAction}
          fmt={fmt}
        />
        <EditDrawer
          kind="pension-asset"
          title="Edit Pension asset"
          deletion={
            <DeleteHeldAssetButton
              item="Pension asset"
              name={pensionAsset.name}
              noun={PENSION_VALUE_NOUN}
              action={deletePensionAssetAction.bind(null, pensionAsset.id)}
            />
          }
        >
          <EditPensionAssetForm pensionAsset={pensionAsset} holders={holders} />
        </EditDrawer>
        <AddDrawer
          kind="pension-asset-value"
          title={`Add ${PENSION_VALUE_NOUN}`}
          description={`What ${pensionAsset.name} is worth on a date, in ${BASE_CURRENCY} before tax.`}
        >
          <RecordDatedValueForm
            noun={PENSION_VALUE_NOUN}
            asset={{ label: 'Pension asset', name: pensionAsset.name }}
            action={recordPensionAssetValueAction.bind(null, pensionAsset.id)}
            hint="Before tax, from its certificate. Zero closes it and keeps its history."
          />
        </AddDrawer>
      </section>
    </NavTransition>
  );
}

'use client';

import { useRouter } from 'next/navigation';
import { useOptimistic, useTransition } from 'react';
import { ChoiceField } from '@/components/choice-field';
import { taxHref } from '@/lib/tax/links';

interface TaxYearFieldProps {
  /** The Tax year the page reads. */
  year: number;
  /** Every Tax year to choose from, latest first. */
  years: readonly number[];
  /** The year still running, read only up to today. */
  currentYear: number;
}

/**
 * The Tax file's year. It is not the Period control: a Tax year is a whole calendar year
 * (GLOSSARY). Choosing one opens the page's address for it, so the choice shows at once and stays
 * through a reload, a link and the way back.
 */
export function TaxYearField({ year, years, currentYear }: TaxYearFieldProps) {
  const router = useRouter();
  const [shown, show] = useOptimistic(year);
  const [isPending, startTransition] = useTransition();

  const open = (chosen: string) =>
    startTransition(() => {
      show(Number(chosen));
      router.push(taxHref(Number(chosen)), { scroll: false });
    });

  return (
    <div aria-busy={isPending || undefined}>
      <ChoiceField
        label="Tax year"
        isLabelHidden
        options={years.map((value) => ({
          value: String(value),
          label: value === currentYear ? `${value} to date` : String(value),
        }))}
        value={String(shown)}
        onValueChange={open}
        className="w-36"
        triggerClassName="w-full pointer-coarse:min-h-11"
      />
    </div>
  );
}

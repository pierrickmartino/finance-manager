'use client';

import { useOptimistic, useState, useTransition } from 'react';
import { ChoiceField } from '@/components/choice-field';
import { categoryLabel } from '@/lib/classification';
import type { ActionResult } from '@/server/actions';
import type { CategoryMark, TaxGroup } from '@/server/services/tax';
import { markCategoryAction } from '../actions';

/** The choice of no Tax group. */
const NO_TAX_GROUP = '';

interface MarkFieldProps {
  category: CategoryMark;
  taxGroups: readonly TaxGroup[];
}

/**
 * A Category's Tax group, saved as soon as it is chosen: the choice shows at once, and goes back
 * to the saved one, saying why, when it could not be saved.
 */
export function MarkField({ category, taxGroups }: MarkFieldProps) {
  const [value, showValue] = useOptimistic(category.taxGroupId ?? NO_TAX_GROUP);
  const [result, setResult] = useState<ActionResult<void> | null>(null);
  const [isPending, startTransition] = useTransition();

  const save = (chosen: string) =>
    startTransition(async () => {
      showValue(chosen);
      setResult(null);
      const saved = await markCategoryAction(category.id, chosen === NO_TAX_GROUP ? null : chosen);
      startTransition(() => setResult(saved));
    });

  return (
    <div aria-busy={isPending || undefined}>
      <ChoiceField
        label={`Tax group of ${categoryLabel(category)}`}
        isLabelHidden
        options={[
          { value: NO_TAX_GROUP, label: 'None' },
          ...taxGroups.map(({ id, name }) => ({ value: id, label: name })),
        ]}
        value={value}
        onValueChange={save}
        error={result && !result.ok ? result.error : undefined}
        className="w-36 sm:w-56"
        triggerClassName="w-full pointer-coarse:min-h-11"
      />
      <p role="status" className="sr-only">
        {result?.ok ? 'Saved.' : ''}
      </p>
    </div>
  );
}

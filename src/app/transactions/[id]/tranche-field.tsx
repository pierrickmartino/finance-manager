import { ChoiceField, type ChoiceOption } from '@/components/choice-field';
import type { TrancheChoice } from '@/server/services/mortgages';

interface TrancheSelectProps {
  label: string;
  /** Names the field for assistive technology only, where the line shows what it names. */
  isLabelHidden?: boolean;
  name?: string;
  tranches: readonly TrancheChoice[];
  value?: string;
  defaultValue?: string;
  onChange?: (trancheId: string) => void;
}

/** "None", then the Tranches grouped by Mortgage, in the choices' order. */
function trancheOptions(tranches: readonly TrancheChoice[]): ChoiceOption[] {
  return [
    { value: '', label: 'None' },
    ...tranches.map((tranche) => ({
      value: tranche.id,
      label: tranche.name,
      group: tranche.mortgageName,
    })),
  ];
}

/**
 * Picks the Tranche a Transaction or Split line names, the one it repays or pays Mortgage
 * interest for, grouped by Mortgage; "None" names no Tranche.
 */
export function TrancheSelect({ tranches, onChange, ...props }: TrancheSelectProps) {
  return <ChoiceField {...props} options={trancheOptions(tranches)} onValueChange={onChange} />;
}

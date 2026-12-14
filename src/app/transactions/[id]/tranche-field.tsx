import type { TrancheChoice } from '@/server/services/mortgages';

const SELECT = 'rounded-md border border-rule-strong bg-surface px-3 py-1.5 text-sm';

interface TrancheSelectProps {
  id?: string;
  name?: string;
  tranches: readonly TrancheChoice[];
  value?: string;
  defaultValue?: string;
  onChange?: (trancheId: string) => void;
  'aria-label'?: string;
}

/** The Mortgages' names, each once, in the choices' order. */
function mortgagesOf(tranches: readonly TrancheChoice[]): string[] {
  return [...new Set(tranches.map((tranche) => tranche.mortgageName))];
}

/**
 * Picks the Tranche a Transaction or Split line names, the one it repays or pays Mortgage
 * interest for, grouped by Mortgage; "None" names no Tranche.
 */
export function TrancheSelect({ tranches, onChange, ...props }: TrancheSelectProps) {
  return (
    <select
      {...props}
      onChange={onChange && ((event) => onChange(event.currentTarget.value))}
      className={SELECT}
    >
      <option value="">None</option>
      {mortgagesOf(tranches).map((mortgage) => (
        <optgroup key={mortgage} label={mortgage}>
          {tranches
            .filter((tranche) => tranche.mortgageName === mortgage)
            .map((tranche) => (
              <option key={tranche.id} value={tranche.id}>
                {tranche.name}
              </option>
            ))}
        </optgroup>
      ))}
    </select>
  );
}

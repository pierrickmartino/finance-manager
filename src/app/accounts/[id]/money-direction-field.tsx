import { SEGMENT_CLASS, SEGMENTED_CONTROL_CLASS } from '@/components/surface';
import { DIRECTION_FIELD, type MoneyDirection } from '@/lib/manual-transactions/direction';

const CHOICES: readonly { value: MoneyDirection; label: string }[] = [
  { value: 'out', label: 'Money out' },
  { value: 'in', label: 'Money in' },
];

interface MoneyDirectionFieldProps {
  value: MoneyDirection;
  onChange: (value: MoneyDirection) => void;
}

/** Whether a Manual transaction's money goes out or comes in, named as the Ledger's columns are. */
export function MoneyDirectionField({ value, onChange }: MoneyDirectionFieldProps) {
  return (
    <div
      role="radiogroup"
      aria-label="Money out or in"
      className={`${SEGMENTED_CONTROL_CLASS} self-start`}
    >
      {CHOICES.map((choice) => (
        <label
          key={choice.value}
          className={`${SEGMENT_CLASS[choice.value === value ? 'on' : 'off']} cursor-pointer pointer-coarse:py-3`}
        >
          <input
            type="radio"
            name={DIRECTION_FIELD}
            value={choice.value}
            checked={choice.value === value}
            onChange={() => onChange(choice.value)}
            className="sr-only"
          />
          {choice.label}
        </label>
      ))}
    </div>
  );
}

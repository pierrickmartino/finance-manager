'use client';

import { TransactionAmount } from '@/components/transaction-amount';
import type { ReactNode } from 'react';
import {
  CHOICE_LABEL_CLASS,
  SECONDARY_BUTTON_CLASS,
  SECTION_TITLE_CLASS,
} from '@/components/surface';
import { useFormatter } from '@/components/formatter-provider';
import { daysBetween } from '@/lib/dates';
import type { PreviewEntry } from '@/server/services/imports';
import {
  ADD_AS_NEW,
  linkSameDateMatches,
  linkValue,
  MANUAL_MATCH_FIELD_PREFIX,
  SKIP_ROW,
} from '../manual-match-decisions';
import { useImportChoices, type ManualMatchChoices } from './import-choices';

interface ManualMatchesProps {
  /** The entries with a Manual match. */
  entries: PreviewEntry[];
  currency: string;
}

/** How far a Manual transaction's typed date is from the bank's. */
function distanceLabel(bankDate: string, typedDate: string): string {
  const days = daysBetween(bankDate, typedDate);
  if (days === 0) return 'same date';
  const count = Math.abs(days);
  return `${count} ${count === 1 ? 'day' : 'days'} ${days < 0 ? 'earlier' : 'later'}`;
}

/** The row each Manual transaction is linked to so far, by the Link choice's value. */
function rowsByLink(choices: ManualMatchChoices): ReadonlyMap<string, string> {
  return new Map(Object.entries(choices).map(([fingerprint, value]) => [value, fingerprint]));
}

interface ChoiceProps {
  name: string;
  value: string;
  isChosen: boolean;
  isDisabled?: boolean;
  onChoose: () => void;
  children: ReactNode;
}

function Choice({ name, value, isChosen, isDisabled = false, onChoose, children }: ChoiceProps) {
  return (
    <label className={`${CHOICE_LABEL_CLASS} ${isDisabled ? 'text-muted' : ''}`}>
      <input
        type="radio"
        name={name}
        value={value}
        checked={isChosen}
        disabled={isDisabled}
        onChange={onChoose}
        required
      />
      <span className="min-w-0 break-words">{children}</span>
    </label>
  );
}

interface ManualMatchRowProps {
  entry: PreviewEntry;
  currency: string;
  /** The row each Manual transaction is linked to so far: it can be linked to one only. */
  linkedRows: ReadonlyMap<string, string>;
}

/** One row of the file, with its Link, Add as new and Skip choices. */
function ManualMatchRow({ entry, currency, linkedRows }: ManualMatchRowProps) {
  const fmt = useFormatter();
  const { manualMatches: choices, chooseManualMatches } = useImportChoices();
  const { fingerprint, bookingDate } = entry;
  const field = (value: string) => ({
    name: `${MANUAL_MATCH_FIELD_PREFIX}${fingerprint}`,
    value,
    isChosen: choices[fingerprint] === value,
    onChoose: () => chooseManualMatches({ [fingerprint]: value }),
  });
  return (
    <fieldset className="flex flex-col gap-2 rounded-md border border-rule-strong p-3 text-sm">
      <legend className="px-1 font-medium">
        {fmt.date(bookingDate)} · {entry.counterpartyName ?? entry.rawDescription} ·{' '}
        <TransactionAmount minor={entry.amountMinor} currency={currency} fmt={fmt} />
      </legend>
      {entry.nearDuplicates.length > 0 && (
        <p className="text-warning">
          An imported Transaction on this Account also has this date and amount.
        </p>
      )}
      {entry.manualMatches.map((match) => {
        const value = linkValue(match.id);
        const linkedRow = linkedRows.get(value);
        const isTaken = linkedRow !== undefined && linkedRow !== fingerprint;
        return (
          <Choice key={match.id} {...field(value)} isDisabled={isTaken}>
            Link to {match.rawDescription}
            {match.counterpartyName && ` (${match.counterpartyName})`}, typed for{' '}
            {fmt.date(match.bookingDate)} ({distanceLabel(bookingDate, match.bookingDate)})
            {isTaken && '. Already linked to another row'}
          </Choice>
        );
      })}
      <Choice {...field(ADD_AS_NEW)}>Add as new</Choice>
      <Choice {...field(SKIP_ROW)}>Skip</Choice>
    </fieldset>
  );
}

/**
 * Rows that may be Manual transactions (ADR-0049), each with its Manual matches, nearest date
 * first, and a Link, Add as new or Skip choice. None is preselected: the browser and the server
 * both refuse the commit while one is missing. Rendered inside the commit form.
 */
export function ManualMatches({ entries, currency }: ManualMatchesProps) {
  const { manualMatches: choices, chooseManualMatches } = useImportChoices();
  if (entries.length === 0) return null;
  const linkedRows = rowsByLink(choices);
  const hasSameDateMatch = Object.keys(linkSameDateMatches(entries, {})).length > 0;
  const sameDateLinks = linkSameDateMatches(entries, choices);
  const sameDateCount = Object.keys(sameDateLinks).length;
  return (
    <section aria-labelledby="manual-matches" className="flex flex-col gap-2">
      <h2 id="manual-matches" className={SECTION_TITLE_CLASS}>
        Possible Manual transactions
      </h2>
      <p className="text-sm text-ink-soft">
        You may already have typed these rows: a Manual transaction has the same amount and a close
        date. Link one to keep its Payee, Category, Tags, Splits and Transfer and take the
        bank&apos;s date and description. Rules then fill only what is empty.
      </p>
      {hasSameDateMatch && (
        <button
          type="button"
          onClick={() => chooseManualMatches(sameDateLinks)}
          disabled={sameDateCount === 0}
          className={`touch-target ${SECONDARY_BUTTON_CLASS} self-start`}
        >
          Link every match with the same date{sameDateCount > 0 && ` (${sameDateCount})`}
        </button>
      )}
      {entries.map((entry) => (
        <ManualMatchRow
          key={entry.fingerprint}
          entry={entry}
          currency={currency}
          linkedRows={linkedRows}
        />
      ))}
    </section>
  );
}

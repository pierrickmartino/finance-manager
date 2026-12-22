'use client';

import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from 'react';
import { FieldError } from '@/components/form';
import { useFormatter } from '@/components/formatter-provider';
import type { ActionResult } from '@/server/actions';
import type { ImportOutcome } from '../actions';
import { isLinkValue } from '../manual-match-decisions';
import { ReconciliationSummary } from '../reconciliation-summary';

/** Choices made in quick succession ask the server for their outcome once. */
const OUTCOME_DELAY_MS = 200;

/** The choice per row with a Manual match: the form field's value, keyed by Fingerprint. */
export type ManualMatchChoices = Readonly<Record<string, string>>;

interface ImportChoices {
  formRef: RefObject<HTMLFormElement | null>;
  /** To call on any change in the commit form. */
  onFormChange: () => void;
  /** What committing the choices so far would do. */
  outcome: ImportOutcome;
  /** Why the choices can't be committed as they are, if the server says so. */
  outcomeError: string | null;
  manualMatches: ManualMatchChoices;
  /** Sets the choice of each given row, keeping the others. */
  chooseManualMatches: (choices: ManualMatchChoices) => void;
  /** Rows with a Manual match and no choice yet. */
  undecidedCount: number;
}

const ImportChoicesContext = createContext<ImportChoices | null>(null);

export function useImportChoices(): ImportChoices {
  const choices = useContext(ImportChoicesContext);
  if (!choices) throw new Error('useImportChoices needs an ImportChoicesProvider');
  return choices;
}

interface ImportChoicesProviderProps {
  /** Rows with a Manual match: each needs a choice. */
  manualMatchCount: number;
  /** The outcome of committing with no choice made. */
  initialOutcome: ImportOutcome;
  /** Works out the outcome of the commit form's choices, on the server. */
  outcomeOf: (formData: FormData) => Promise<ActionResult<ImportOutcome>>;
  children: ReactNode;
}

/**
 * Holds the choices made on an Import preview and keeps their outcome (what is added and linked,
 * and whether the balances then add up) in step with them. The commit form is the source of
 * truth: its fields are what the outcome is asked for and what is committed.
 */
export function ImportChoicesProvider({
  manualMatchCount,
  initialOutcome,
  outcomeOf,
  children,
}: ImportChoicesProviderProps) {
  const formRef = useRef<HTMLFormElement>(null);
  const [manualMatches, setManualMatches] = useState<ManualMatchChoices>({});
  /** Counts the changes; 0 is the page as loaded, whose outcome is already known. */
  const [changeCount, setChangeCount] = useState(0);
  const [outcome, setOutcome] = useState(initialOutcome);
  const [outcomeError, setOutcomeError] = useState<string | null>(null);
  const outcomeOfRef = useRef(outcomeOf);

  useEffect(() => {
    if (changeCount === 0) return;
    let isStale = false;
    const timer = setTimeout(async () => {
      if (!formRef.current) return;
      const result = await outcomeOfRef.current(new FormData(formRef.current));
      if (isStale) return;
      if (result.ok) setOutcome(result.data);
      setOutcomeError(result.ok ? null : result.error);
    }, OUTCOME_DELAY_MS);
    return () => {
      isStale = true;
      clearTimeout(timer);
    };
  }, [changeCount]);

  const value = useMemo((): ImportChoices => {
    const onFormChange = (): void => setChangeCount((count) => count + 1);
    return {
      formRef,
      onFormChange,
      outcome,
      outcomeError,
      manualMatches,
      chooseManualMatches: (choices) => {
        setManualMatches((current) => ({ ...current, ...choices }));
        onFormChange();
      },
      undecidedCount: manualMatchCount - Object.keys(manualMatches).length,
    };
  }, [manualMatchCount, manualMatches, outcome, outcomeError]);

  return <ImportChoicesContext value={value}>{children}</ImportChoicesContext>;
}

/** The rows still to decide on, as the commit form says it. */
export function undecidedLabel(count: number): string {
  return count === 1
    ? '1 row that may be a Manual transaction still needs a choice.'
    : `${count} rows that may be Manual transactions still need a choice.`;
}

interface ReconciliationOfChoicesProps {
  currency: string;
  isOpeningBalanceDerived: boolean;
}

/** Whether the balances add up with the choices made so far. */
export function ReconciliationOfChoices({
  currency,
  isOpeningBalanceDerived,
}: ReconciliationOfChoicesProps) {
  const { outcome, outcomeError, undecidedCount } = useImportChoices();
  const fmt = useFormatter();
  if (outcomeError) return <FieldError message={outcomeError} />;
  return (
    <div aria-live="polite" className="flex flex-col gap-1">
      <ReconciliationSummary
        reconciliation={outcome.reconciliation}
        currency={currency}
        fmt={fmt}
        isOpeningBalanceDerived={isOpeningBalanceDerived}
      />
      {undecidedCount > 0 && (
        <p className="text-sm text-muted">
          {undecidedLabel(undecidedCount)} The balances count rows without a choice as skipped.
        </p>
      )}
    </div>
  );
}

/** Hides a row's choices that no longer apply once it is linked to a Manual transaction. */
export function UnlessLinked({
  fingerprint,
  children,
}: {
  fingerprint: string;
  children: ReactNode;
}) {
  const choice = useImportChoices().manualMatches[fingerprint];
  return choice !== undefined && isLinkValue(choice) ? null : children;
}

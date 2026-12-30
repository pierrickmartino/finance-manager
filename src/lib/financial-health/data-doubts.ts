import { plural } from '@/lib/reporting/drill-summary';
import {
  type ConfidenceReason,
  type DataConfidence,
  doubtsOfChange,
  type FinancialHealth,
  type FinancialIndicator,
  type HealthLink,
  type ReasonSubject,
} from './indicator';

/**
 * What casts doubt on Financial health's figures, told by what it is about rather than by figure
 * (ADR-0063): one Account out of date leaves most of them Partial, and is fixed once.
 */

type SubjectKind = ReasonSubject['kind'];

/** A reason about the household's data. */
export type DataReason = ConfidenceReason & { about: ReasonSubject };

const isDataReason = (reason: ConfidenceReason): reason is DataReason => reason.about !== undefined;

const subjectKey = ({ kind, id }: Pick<ReasonSubject, 'kind' | 'id'>): string => `${kind} ${id}`;

/** A confidence's reasons: the figure's own, its note last, then those about the data. */
export function splitReasons({ reasons, note }: Pick<DataConfidence, 'reasons' | 'note'>): {
  own: ConfidenceReason[];
  data: DataReason[];
} {
  const own = reasons.filter((reason) => !isDataReason(reason));
  return { own: note ? [...own, note] : own, data: reasons.filter(isDataReason) };
}

/** Two Accounts can share a name, at different Banks: their links tell them apart. */
const isSame = (a: ConfidenceReason, b: ConfidenceReason): boolean =>
  a.text === b.text && a.link?.href === b.link?.href;

/**
 * An insight's Data confidence less what the indicator it is told beside says already, of its value
 * or its change; its level stays. `isCut` when something was left out.
 */
export function confidenceBeyond(
  confidence: DataConfidence,
  indicator: FinancialIndicator | null,
): { confidence: DataConfidence; isCut: boolean } {
  if (!indicator) return { confidence, isCut: false };
  const told = [indicator.confidence, doubtsOfChange(indicator)].flatMap((one) =>
    one ? [...one.reasons, ...(one.note ? [one.note] : [])] : [],
  );
  const isNew = (reason: ConfidenceReason) => !told.some((other) => isSame(other, reason));
  const { level, reasons, note } = confidence;
  const left = reasons.filter(isNew);
  const isNoteNew = note !== undefined && isNew(note);
  return {
    confidence: { level, reasons: left, ...(isNoteNew && { note }) },
    isCut: left.length < reasons.length || (note !== undefined && !isNoteNew),
  };
}

/** How several of a kind are counted, in the order they are told. */
const COUNTED: Record<SubjectKind, (count: number) => string> = {
  Account: (count) => plural(count, 'Account'),
  Mortgage: (count) => plural(count, 'Mortgage'),
  'Real Estate': (count) => `${count} Real Estate`,
  'Life policy': (count) => `${count} Life ${count === 1 ? 'policy' : 'policies'}`,
  'Pension asset': (count) => plural(count, 'Pension asset'),
  'FX rates': () => 'the FX rates',
};

const upperFirst = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);

/** What the reasons are about, by kind: "4 Accounts, 1 Mortgage and the FX rates". */
export function countSubjects(subjects: readonly Pick<ReasonSubject, 'kind' | 'id'>[]): string {
  const distinct = new Map(subjects.map((subject) => [subjectKey(subject), subject.kind]));
  const kinds = [...distinct.values()];
  const counted = Object.entries(COUNTED).flatMap(([kind, words]) => {
    const count = kinds.filter((one) => one === kind).length;
    return count === 0 ? [] : [words(count)];
  });
  const last = counted.at(-1) ?? '';
  return upperFirst(counted.length < 2 ? last : `${counted.slice(0, -1).join(', ')} and ${last}`);
}

/** One thing to fix, with everything wrong with it. */
export interface DataDoubt {
  /** Unique in the list. */
  key: string;
  subject: Pick<ReasonSubject, 'kind' | 'id' | 'name'>;
  /** Each said of its name: "has no Import yet". */
  problems: readonly string[];
  /** Where they are fixed. */
  links: readonly HealthLink[];
  /** How many indicators it casts doubt on, by their value or their change. */
  affected: number;
}

const dataReasonsOf = ({ confidence, change }: FinancialIndicator): DataReason[] =>
  [...confidence.reasons, ...(change?.confidence.reasons ?? [])].filter(isDataReason);

/** What casts doubt on the indicators, that on the most of them first. */
export function dataDoubts({ dimensions }: Pick<FinancialHealth, 'dimensions'>): DataDoubt[] {
  const byIndicator = dimensions
    .flatMap(({ indicators }) => indicators)
    .map((indicator) => dataReasonsOf(indicator));
  const all = byIndicator.flat();
  const keys = [...new Set(all.map(({ about }) => subjectKey(about)))];
  return keys
    .map((key): DataDoubt => {
      const isAbout = ({ about }: DataReason) => subjectKey(about) === key;
      const reasons = all.filter(isAbout);
      const { kind, id, name } = reasons[0]!.about;
      const links = reasons.flatMap(({ link }) => (link ? [link] : []));
      return {
        key,
        subject: { kind, id, name },
        problems: [...new Set(reasons.map(({ about }) => about.problem))],
        links: [...new Map(links.map((link) => [link.href, link])).values()],
        affected: byIndicator.filter((ofOne) => ofOne.some(isAbout)).length,
      };
    })
    .sort((a, b) => b.affected - a.affected);
}

/** "4 Accounts and 1 Real Estate leave figures Partial or Unavailable." */
export function doubtsInWords(doubts: readonly DataDoubt[]): string {
  const [first] = doubts;
  const isOne = doubts.length === 1 && first?.subject.kind !== 'FX rates';
  const counted = countSubjects(doubts.map(({ subject }) => subject));
  return `${counted} ${isOne ? 'leaves' : 'leave'} figures Partial or Unavailable.`;
}

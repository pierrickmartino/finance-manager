'use client';

import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { useEffect, useMemo, useState } from 'react';
import { useFormatter } from '@/components/formatter-provider';
import {
  CARD_CLASS,
  GROUP_LABEL_CLASS,
  SECONDARY_BUTTON_CLASS,
  SEGMENTED_CONTROL_CLASS,
  SEGMENT_CLASS,
} from '@/components/surface';
import { evaluateRules, type RuleEvaluation } from '@/server/services/rules/evaluator';
import {
  compile,
  toSubject,
  type PartKind,
  type ProtoData,
  type ProtoPart,
  type ProtoRule,
  type ProtoTransaction,
} from './model';
import { PartChip, RuleLinks } from './parts';

const STEP_MS = 420;
const TYPING_PAUSE_MS = 250;
const SLOTS: readonly { kind: PartKind; label: string }[] = [
  { kind: 'payee', label: 'Payee' },
  { kind: 'category', label: 'Category' },
  { kind: 'tag', label: 'Tags' },
];

type Probe = Omit<ProtoTransaction, 'id'>;

/** PROTOTYPE B, Test bench: one Transaction falls through the Rules, each value flying to its slot. */
export function VariantB({ rules, transactions }: ProtoData) {
  const [probe, setProbe] = useState<Probe>(
    transactions[0] ?? {
      description: '',
      counterpartyName: null,
      amountMinor: -5000,
      currency: 'CHF',
      bookingDate: new Date().toISOString().slice(0, 10),
      accountId: '',
    },
  );
  const [index, setIndex] = useState(0);
  const [run, setRun] = useState(0);
  const compiled = useMemo(() => compile(rules), [rules]);
  const evaluation = evaluateRules(compiled, toSubject(probe));

  const edit = (change: Partial<Probe>) => {
    setProbe((current) => ({ ...current, ...change }));
  };
  const show = (at: number) => {
    const next = transactions[(at + transactions.length) % transactions.length];
    if (!next) return;
    setIndex((at + transactions.length) % transactions.length);
    setProbe(next);
    setRun((count) => count + 1);
  };

  return (
    <div className="grid items-start gap-x-10 gap-y-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
      <div className="flex flex-col gap-6 lg:sticky lg:top-6">
        <ProbeForm
          probe={probe}
          onEdit={edit}
          onStep={(delta) => show(index + delta)}
          onReplay={() => setRun((count) => count + 1)}
        />
        <RecentPicker transactions={transactions} onPick={show} />
      </div>
      <Cascade
        // A new Transaction, or a changed outcome, falls from the top again.
        key={`${run}:${evaluation.matchedRuleIds.join()}`}
        rules={rules}
        evaluation={evaluation}
      />
    </div>
  );
}

interface ProbeFormProps {
  probe: Probe;
  onEdit: (change: Partial<Probe>) => void;
  onStep: (delta: -1 | 1) => void;
  onReplay: () => void;
}

function ProbeForm({ probe, onEdit, onStep, onReplay }: ProbeFormProps) {
  const isIn = probe.amountMinor > 0;
  const absolute = Math.abs(probe.amountMinor);
  return (
    <section aria-label="Transaction to test" className="flex flex-col gap-4">
      <label className="flex flex-col gap-1">
        <span className={GROUP_LABEL_CLASS}>Description, as the Bank writes it</span>
        <textarea
          value={probe.description}
          rows={2}
          spellCheck={false}
          onChange={(event) => onEdit({ description: event.target.value, counterpartyName: null })}
          className="field-sizing-content w-full resize-none border-b border-rule-strong bg-transparent py-2 font-display text-2xl leading-tight tracking-tight break-words"
        />
      </label>
      <div className="flex flex-wrap items-end gap-4">
        <label className="flex flex-col gap-1">
          <span className={GROUP_LABEL_CLASS}>Amount in {probe.currency}</span>
          <input
            type="number"
            min={0}
            step="0.05"
            value={absolute / 100}
            onChange={(event) =>
              onEdit({
                amountMinor: Math.round(Number(event.target.value) * 100) * (isIn ? 1 : -1),
              })
            }
            className="w-36 border-b border-rule-strong bg-transparent py-1 font-display text-xl tabular-nums"
          />
        </label>
        <div role="group" aria-label="Direction" className={SEGMENTED_CONTROL_CLASS}>
          {[false, true].map((value) => (
            <button
              key={String(value)}
              type="button"
              aria-pressed={isIn === value}
              className={SEGMENT_CLASS[isIn === value ? 'on' : 'off']}
              onClick={() => onEdit({ amountMinor: value ? absolute : -absolute })}
            >
              {value ? 'Money in' : 'Money out'}
            </button>
          ))}
        </div>
      </div>
      {probe.counterpartyName && (
        <p className="text-xs text-muted">Counterparty: {probe.counterpartyName}</p>
      )}
      <div className="flex flex-wrap gap-2">
        <button type="button" className={SECONDARY_BUTTON_CLASS} onClick={onReplay}>
          Run again
        </button>
        <button type="button" className={SECONDARY_BUTTON_CLASS} onClick={() => onStep(-1)}>
          Newer
        </button>
        <button type="button" className={SECONDARY_BUTTON_CLASS} onClick={() => onStep(1)}>
          Older
        </button>
      </div>
    </section>
  );
}

const RECENT_SHOWN = 8;

interface RecentPickerProps {
  transactions: readonly ProtoTransaction[];
  onPick: (index: number) => void;
}

function RecentPicker({ transactions, onPick }: RecentPickerProps) {
  const fmt = useFormatter();
  return (
    <section aria-label="Recent Transactions" className="hidden flex-col gap-1 lg:flex">
      <h2 className={GROUP_LABEL_CLASS}>Or take a recent Transaction</h2>
      <ul>
        {transactions.slice(0, RECENT_SHOWN).map((item, i) => (
          <li key={item.id}>
            <button
              type="button"
              onClick={() => onPick(i)}
              className="flex w-full items-baseline justify-between gap-3 rounded-md border-b border-rule px-1 py-1.5 text-left text-sm hover:bg-sunken"
            >
              <span className="truncate">{item.description}</span>
              <span className="shrink-0 text-muted tabular-nums">
                {fmt.amount(item.amountMinor, { currency: item.currency })}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

type Segment = { type: 'passed'; rules: ProtoRule[] } | { type: 'matched'; rule: ProtoRule };

function toSegments(rules: readonly ProtoRule[], matchedIds: readonly string[]): Segment[] {
  return rules.reduce<Segment[]>((segments, rule) => {
    if (matchedIds.includes(rule.id)) return [...segments, { type: 'matched', rule }];
    const last = segments.at(-1);
    return last?.type === 'passed'
      ? [...segments.slice(0, -1), { type: 'passed', rules: [...last.rules, rule] }]
      : [...segments, { type: 'passed', rules: [rule] }];
  }, []);
}

/** The Rule that gave this value, or the one that had already set the field. */
function winnerOf(part: ProtoPart, evaluation: RuleEvaluation): string | undefined {
  if (part.kind === 'tag') return evaluation.tags.find((tag) => tag.id === part.id)?.ruleId;
  return evaluation[part.kind]?.ruleId;
}

function Cascade({ rules, evaluation }: { rules: ProtoRule[]; evaluation: RuleEvaluation }) {
  const isReduced = useReducedMotion();
  const segments = toSegments(rules, evaluation.matchedRuleIds);
  const [reached, setReached] = useState(0);
  const isDone = reached >= segments.length;
  useEffect(() => {
    if (isDone) return;
    const delay = isReduced ? 0 : reached === 0 ? TYPING_PAUSE_MS : STEP_MS;
    const timer = setTimeout(() => setReached((count) => count + 1), delay);
    return () => clearTimeout(timer);
  }, [reached, isDone, isReduced]);

  const landed = segments
    .slice(0, reached)
    .flatMap((segment) =>
      segment.type === 'matched'
        ? segment.rule.parts
            .filter((part) => winnerOf(part, evaluation) === segment.rule.id)
            .map((part) => ({ part, rule: segment.rule }))
        : [],
    );
  const numberOf = (id: string) => rules.findIndex((rule) => rule.id === id) + 1;

  return (
    <div className="flex flex-col gap-6">
      <Slots landed={landed} isDone={isDone} numberOf={numberOf} />
      <ol aria-label="Rules it falls through" className="relative flex flex-col gap-2 pl-7">
        <span aria-hidden className="absolute inset-y-2 left-2 w-px bg-rule" />
        {segments.map((segment, i) => (
          <motion.li
            key={segment.type === 'matched' ? segment.rule.id : `passed-${segment.rules[0]!.id}`}
            initial={false}
            animate={{ opacity: i < reached ? 1 : 0.35 }}
            className="relative"
          >
            {i === Math.min(reached, segments.length) - 1 && (
              <motion.span
                aria-hidden
                layoutId="probe"
                className="absolute top-2.5 -left-[1.4375rem] size-2.5 rounded-full bg-accent ring-4 ring-paper"
              />
            )}
            {segment.type === 'passed' ? (
              <PassedRules rules={segment.rules} numberOf={numberOf} />
            ) : (
              <MatchedRule
                rule={segment.rule}
                evaluation={evaluation}
                isReached={i < reached}
                numberOf={numberOf}
              />
            )}
          </motion.li>
        ))}
      </ol>
    </div>
  );
}

interface SlotsProps {
  landed: { part: ProtoPart; rule: ProtoRule }[];
  isDone: boolean;
  numberOf: (id: string) => number;
}

function Slots({ landed, isDone, numberOf }: SlotsProps) {
  return (
    <section aria-label="Result" aria-busy={!isDone}>
      <dl className="grid grid-cols-1 border-y border-rule sm:grid-cols-3 sm:divide-x sm:divide-rule">
        {SLOTS.map(({ kind, label }) => {
          const values = landed.filter(({ part }) => part.kind === kind);
          return (
            <div
              key={kind}
              className="flex min-h-20 min-w-0 flex-col gap-1.5 py-3 sm:px-4 sm:first:pl-0"
            >
              <dt className={GROUP_LABEL_CLASS}>{label}</dt>
              {values.map(({ part, rule }) => (
                <dd key={part.id} className="flex min-w-0 flex-col items-start gap-0.5">
                  <motion.span layoutId={`part-${rule.id}-${part.id}`} className="z-10 max-w-full">
                    <PartChip part={part} />
                  </motion.span>
                  <span className="text-xs text-muted tabular-nums">by #{numberOf(rule.id)}</span>
                </dd>
              ))}
              {values.length === 0 && (
                <dd className="text-sm text-muted">{isDone ? 'Not set' : '…'}</dd>
              )}
            </div>
          );
        })}
      </dl>
    </section>
  );
}

interface PassedRulesProps {
  rules: ProtoRule[];
  numberOf: (id: string) => number;
}

function PassedRules({ rules, numberOf }: PassedRulesProps) {
  const [isOpen, setIsOpen] = useState(false);
  const first = numberOf(rules[0]!.id);
  const range = rules.length === 1 ? `#${first}` : `#${first} to #${first + rules.length - 1}`;
  return (
    <div className="text-sm text-muted">
      <button
        type="button"
        aria-expanded={isOpen}
        onClick={() => setIsOpen(!isOpen)}
        className="rounded-md py-1 tabular-nums hover:text-ink"
      >
        {range} {rules.length === 1 ? 'does' : 'do'} not match {isOpen ? '−' : '+'}
      </button>
      <AnimatePresence initial={false}>
        {isOpen && (
          <motion.ul
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            className="overflow-hidden"
          >
            {rules.map((rule) => (
              <li key={rule.id} className="truncate py-0.5 text-xs">
                #{numberOf(rule.id)} {rule.name}
                {rule.enabled ? `: ${rule.words.join(' and ')}` : ' (Disabled)'}
              </li>
            ))}
          </motion.ul>
        )}
      </AnimatePresence>
    </div>
  );
}

interface MatchedRuleProps {
  rule: ProtoRule;
  evaluation: RuleEvaluation;
  isReached: boolean;
  numberOf: (id: string) => number;
}

function MatchedRule({ rule, evaluation, isReached, numberOf }: MatchedRuleProps) {
  return (
    <article aria-label={rule.name} className={`${CARD_CLASS} flex flex-col gap-3 p-4`}>
      <header>
        <h3 className="text-sm font-semibold">
          <span className="font-normal text-muted tabular-nums">#{numberOf(rule.id)}</span>{' '}
          {rule.name}
        </h3>
        <p className="text-xs text-muted">{rule.words.join(' and ')}</p>
      </header>
      <ul className="flex flex-col gap-1.5">
        {rule.parts.map((part) => {
          const winner = winnerOf(part, evaluation);
          const isWinner = winner === rule.id;
          return (
            <li
              key={part.id}
              className="flex min-h-6 min-w-0 items-center gap-2 text-xs text-muted"
            >
              {isWinner && isReached ? (
                <span>{part.name} set</span>
              ) : isWinner ? (
                <motion.span layoutId={`part-${rule.id}-${part.id}`} className="z-10 max-w-full">
                  <PartChip part={part} />
                </motion.span>
              ) : (
                <>
                  <PartChip part={part} isLost />
                  {winner && <span className="shrink-0">already set by #{numberOf(winner)}</span>}
                </>
              )}
            </li>
          );
        })}
      </ul>
      <div className="flex flex-wrap items-center gap-2">
        <RuleLinks rule={rule} />
      </div>
    </article>
  );
}

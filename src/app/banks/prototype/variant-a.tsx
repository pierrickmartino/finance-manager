'use client';

/*
 * PROTOTYPE, throwaway. A, Skyline: what each Bank holds stands above a zero line and what is owed
 * hangs below it, one block per Account, all at one scale. Picking a Bank widens its column into
 * its detail while the others narrow. On a phone the detail opens under the skyline instead.
 */
import { AnimatePresence, motion } from 'motion/react';
import { useState, type CSSProperties } from 'react';
import { useFormatter } from '@/components/formatter-provider';
import { Logo } from '@/components/logo';
import { RollingAmount } from '@/components/rolling-amount';
import {
  HEADLINE_AMOUNT_CLASS,
  SECTION_TITLE_CLASS,
  SMALL_BUTTON_CLASS,
} from '@/components/surface';
import {
  AccountRows,
  BankNotes,
  counted,
  sum,
  usePicked,
  type ProtoAccount,
  type ProtoBank,
  type VariantProps,
} from './shared';

const HEIGHT = 400;
const OPEN_GROW = 5;
const HELD_FILLS = ['bg-ramp-2', 'bg-ramp-3', 'bg-ramp-4', 'bg-ramp-5'];

const blocksOf = (bank: ProtoBank, hasLoans: boolean) => {
  const drawn = counted(bank).filter((a) => hasLoans || a.kind !== 'loan');
  const bySize = (a: ProtoAccount, b: ProtoAccount) =>
    Math.abs(b.chfMinor!) - Math.abs(a.chfMinor!);
  return {
    held: drawn.filter((a) => a.chfMinor! > 0).sort(bySize),
    owed: drawn.filter((a) => a.chfMinor! < 0).sort(bySize),
  };
};
const totalOf = (accounts: ProtoAccount[]) => Math.abs(sum(accounts.map((a) => a.chfMinor!)));

export function VariantA({ banks }: VariantProps) {
  const fmt = useFormatter();
  const [picked, pick] = usePicked();
  const [pointedBank, setPointedBank] = useState<string | null>(null);
  const [pointedAccount, setPointedAccount] = useState<string | null>(null);
  const [hasLoans, setHasLoans] = useState(false);

  const columns = banks.map((bank) => ({ bank, ...blocksOf(bank, hasLoans) }));
  const mostHeld = Math.max(1, ...columns.map(({ held }) => totalOf(held)));
  const mostOwed = Math.max(0, ...columns.map(({ owed }) => totalOf(owed)));
  const scale = HEIGHT / (mostHeld + mostOwed);
  const zero = mostHeld * scale;

  const shown = banks.find(({ id }) => id === (pointedBank ?? picked));
  const open = banks.find(({ id }) => id === picked);
  const heldInAll = sum(banks.map((bank) => totalOf(blocksOf(bank, true).held)));
  const loans = banks.flatMap((b) => counted(b).filter((a) => a.kind === 'loan'));

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <p className="flex flex-col">
          <span className="text-sm text-muted">
            {shown
              ? `${shown.name} · ${fmt.percent(totalOf(blocksOf(shown, true).held) / Math.max(1, heldInAll))} of what your Banks hold`
              : `${banks.length} Banks, loans deducted`}
          </span>
          <span className={HEADLINE_AMOUNT_CLASS}>
            <RollingAmount
              text={fmt.amount(shown ? shown.chfMinor : sum(banks.map((b) => b.chfMinor)), {
                currency: 'CHF',
              })}
            />
          </span>
        </p>
        {loans.length > 0 && (
          <div className="flex items-center gap-3 text-xs text-muted">
            <span className="tabular-nums">
              Loans {fmt.amount(sum(loans.map((a) => a.chfMinor!)), { currency: 'CHF' })}
              {!hasLoans && ', not drawn'}
            </span>
            <button
              type="button"
              aria-pressed={hasLoans}
              onClick={() => setHasLoans(!hasLoans)}
              className={SMALL_BUTTON_CLASS}
            >
              {hasLoans ? 'Hide loans' : 'Draw loans'}
            </button>
          </div>
        )}
      </div>

      <div className="relative">
        <motion.div
          aria-hidden
          initial={false}
          animate={{ y: zero }}
          className="pointer-events-none absolute inset-x-0 top-0 z-10 border-t border-rule-strong"
        />
        <ul className="flex gap-1.5 sm:gap-3">
          {columns.map(({ bank, held, owed }) => {
            const isOpen = bank.id === picked;
            return (
              <motion.li
                key={bank.id}
                initial={false}
                animate={{ '--grow': isOpen ? OPEN_GROW : 1, '--bar': isOpen ? '88px' : '420px' }}
                style={{ '--grow': 1, '--bar': '420px' } as CSSProperties}
                className="flex min-w-0 flex-1 md:[flex-grow:var(--grow)]"
              >
                <button
                  type="button"
                  aria-expanded={isOpen}
                  aria-label={`${bank.name}, ${fmt.amount(bank.chfMinor, { currency: 'CHF' })}`}
                  onClick={() => pick(isOpen ? null : bank.id)}
                  onPointerEnter={() => setPointedBank(bank.id)}
                  onPointerLeave={() => setPointedBank(null)}
                  className="group flex w-full min-w-0 shrink-0 flex-col text-left md:max-w-[var(--bar)]"
                >
                  <span
                    className={`relative block w-full rounded-md transition-colors group-hover:bg-surface ${isOpen ? 'bg-surface' : ''}`}
                    style={{ height: HEIGHT }}
                  >
                    <Blocks
                      accounts={held}
                      zero={zero}
                      scale={scale}
                      pointed={pointedAccount}
                      isDimmed={picked !== null && !isOpen}
                    />
                    <Blocks
                      accounts={owed}
                      zero={zero}
                      scale={scale}
                      pointed={pointedAccount}
                      isDimmed={picked !== null && !isOpen}
                      isOwed
                    />
                  </span>
                  <span className="mt-3 flex w-full min-w-0 flex-col gap-1.5">
                    <Logo name={bank.name} logoUrl={bank.logo} size="sm" />
                    <span className={`truncate text-sm ${isOpen ? 'font-medium' : ''}`}>
                      {bank.name}
                    </span>
                    <span className="hidden truncate text-xs text-muted tabular-nums sm:block">
                      {fmt.amount(bank.chfMinor, { isWhole: true })}
                    </span>
                  </span>
                </button>
                <AnimatePresence initial={false} mode="popLayout">
                  {isOpen && (
                    <motion.div
                      key="detail"
                      initial={{ opacity: 0, x: -12 }}
                      animate={{ opacity: 1, x: 0 }}
                      exit={{ opacity: 0 }}
                      className="relative z-20 hidden max-h-[29rem] min-w-0 flex-1 overflow-y-auto bg-paper pr-1 pl-5 md:block"
                    >
                      <Detail bank={bank} pointed={pointedAccount} onPoint={setPointedAccount} />
                    </motion.div>
                  )}
                </AnimatePresence>
              </motion.li>
            );
          })}
        </ul>
      </div>
      {open && (
        <div className="border-t border-rule pt-4 md:hidden">
          <Detail bank={open} pointed={pointedAccount} onPoint={setPointedAccount} />
        </div>
      )}
    </div>
  );
}

interface BlocksProps {
  accounts: ProtoAccount[];
  zero: number;
  scale: number;
  pointed: string | null;
  isDimmed: boolean;
  isOwed?: boolean;
}

/** The Accounts stacked away from the zero line, the largest against it. */
function Blocks({ accounts, zero, scale, pointed, isDimmed, isOwed = false }: BlocksProps) {
  const heights = accounts.map((a) => Math.max(2, Math.abs(a.chfMinor!) * scale));
  return accounts.map((account, i) => {
    const before = sum(heights.slice(0, i));
    const height = heights[i]!;
    const isFaded = pointed ? pointed !== account.id : isDimmed;
    return (
      <motion.span
        key={account.id}
        initial={{ opacity: 0, height: 0, top: zero }}
        animate={{
          opacity: isFaded ? 0.35 : 1,
          top: isOwed ? zero + before : zero - before - height,
          height: Math.max(1, height - 1),
        }}
        className={`absolute inset-x-1 block rounded-sm ${
          isOwed
            ? 'border border-dashed border-ramp-3 bg-sunken'
            : HELD_FILLS[Math.min(i, HELD_FILLS.length - 1)]
        }`}
      />
    );
  });
}

function Detail({
  bank,
  pointed,
  onPoint,
}: {
  bank: ProtoBank;
  pointed: string | null;
  onPoint: (id: string | null) => void;
}) {
  const fmt = useFormatter();
  return (
    <article aria-label={bank.name} className="flex flex-col gap-3">
      <h2 className={SECTION_TITLE_CLASS}>{bank.name}</h2>
      {bank.byCurrency.length > 1 && (
        <dl aria-label="Totals by Currency" className="flex flex-wrap gap-x-6 gap-y-2 text-sm">
          {bank.byCurrency.map(({ currency, amountMinor }) => (
            <div key={currency}>
              <dt className="text-xs text-muted">In {currency}</dt>
              <dd className="tabular-nums">{fmt.amount(amountMinor, { currency })}</dd>
            </div>
          ))}
        </dl>
      )}
      <AccountRows bank={bank} pointed={pointed} onPoint={onPoint} />
      <BankNotes bank={bank} />
    </article>
  );
}

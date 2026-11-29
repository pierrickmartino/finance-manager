'use client';

/**
 * PROTOTYPE ONLY — throwaway. Three structurally different sign-in pages on the existing
 * `/login` route, switchable via `?variant=A|B|C` and the floating bar. All three post to the
 * real `loginAction`; only the rendering differs. See SKILL: .claude/skills/prototype/UI.md.
 */

import { useActionState, useRef, useState } from 'react';
import { FieldError, SubmitButton, TextField } from '@/components/form';
import {
  CARD_CLASS,
  GHOST_BUTTON_CLASS,
  INSIGHT_TILE_CLASS,
  LINK_BUTTON_CLASS,
  PAGE_TITLE_CLASS,
  PRIMARY_BUTTON_CLASS,
} from '@/components/surface';
import { RampGradient, gradientFill, useRampGradientIds } from '@/components/ramp-gradient';
import { RAMP_FILLS } from '@/lib/color/ramp-fills';
import { loginAction } from './actions';

export const LOGIN_VARIANTS = [
  { key: 'A', name: 'Glass card' },
  { key: 'B', name: 'Split atmosphere' },
  { key: 'C', name: 'Two steps' },
] as const;

function Brand({ className = '' }: { className?: string }) {
  return (
    <span className={`flex items-center gap-1.5 font-display text-base ${className}`}>
      <span aria-hidden="true" className="h-2 w-2 rounded-full bg-accent" />
      Finance Manager
    </span>
  );
}

// A: a centred glass card -------------------------------------------------------------------

export function VariantA() {
  const [state, formAction, isPending] = useActionState(loginAction, null);
  return (
    <section className="flex min-h-[80vh] flex-col items-center justify-center gap-6">
      <Brand />
      <div className={`${CARD_CLASS} w-full max-w-sm p-6`}>
        <h1 className={PAGE_TITLE_CLASS}>Welcome back</h1>
        <p className="mt-1 text-sm text-muted">Sign in to your household ledger.</p>
        <form action={formAction} className="mt-6 flex flex-col gap-4">
          <TextField
            label="Password"
            name="password"
            type="password"
            autoComplete="current-password"
            required
          />
          <TextField
            label="Authenticator or recovery code"
            name="code"
            autoComplete="one-time-code"
            placeholder="123 456"
            required
          />
          <SubmitButton isPending={isPending}>{isPending ? 'Signing in…' : 'Sign in'}</SubmitButton>
          {state && !state.ok && <FieldError message={state.error} />}
        </form>
      </div>
      <p className="max-w-sm text-center text-xs text-muted">
        Lost your phone? Type one of your recovery codes in the code field.
      </p>
    </section>
  );
}

// B: split screen, the ramp's atmosphere on one side ---------------------------------------

function DecorativeFlow() {
  const idOf = useRampGradientIds();
  return (
    <svg
      viewBox="0 0 300 120"
      preserveAspectRatio="none"
      className="h-32 w-full"
      aria-hidden="true"
    >
      <defs>
        <RampGradient id={idOf('area')} fill={RAMP_FILLS.sparkline} />
      </defs>
      <path
        d="M0 95 C 40 90, 60 70, 100 72 S 160 40, 200 48 S 260 20, 300 14 L 300 120 L 0 120 Z"
        fill={gradientFill(idOf('area'))}
      />
      <path
        d="M0 95 C 40 90, 60 70, 100 72 S 160 40, 200 48 S 260 20, 300 14"
        fill="none"
        stroke="var(--color-ramp-1)"
        strokeWidth="2"
      />
    </svg>
  );
}

export function VariantB() {
  const [state, formAction, isPending] = useActionState(loginAction, null);
  return (
    <section className="grid min-h-[85vh] gap-8 lg:grid-cols-2 lg:items-stretch">
      <div className={`${INSIGHT_TILE_CLASS} flex flex-col justify-between gap-10`}>
        <Brand />
        <div className="flex flex-col gap-3">
          <p className="font-display text-3xl leading-tight tracking-tight text-pretty">
            Every franc of the household, in one place.
          </p>
          <p className="text-sm text-on-ramp/75">
            Accounts, budgets and analytics, private to you and protected by two factors.
          </p>
        </div>
        <DecorativeFlow />
      </div>
      <div className="flex flex-col justify-center px-1 lg:px-12">
        <div className="w-full max-w-sm">
          <h1 className={PAGE_TITLE_CLASS}>Sign in</h1>
          <form action={formAction} className="mt-6 flex flex-col gap-5">
            <TextField
              label="Password"
              name="password"
              type="password"
              autoComplete="current-password"
              required
              className="py-2.5 text-base"
            />
            <div className="flex flex-col gap-1">
              <TextField
                label="Authenticator code"
                name="code"
                autoComplete="one-time-code"
                inputMode="text"
                required
                className="py-2.5 text-base tracking-widest"
              />
              <span className="text-xs text-muted">Or a recovery code, like abcde-fghjk.</span>
            </div>
            <button
              type="submit"
              disabled={isPending}
              className={`${PRIMARY_BUTTON_CLASS} py-2.5 text-base`}
            >
              {isPending ? 'Signing in…' : 'Sign in'}
            </button>
            {state && !state.ok && <FieldError message={state.error} />}
          </form>
        </div>
      </div>
    </section>
  );
}

// C: two steps, password then a segmented code ----------------------------------------------

const DIGITS = 6;
const INPUT = 'rounded-md border border-rule-strong bg-surface text-ink';

function CodeBoxes({ value, onChange }: { value: string; onChange: (next: string) => void }) {
  const refs = useRef<Array<HTMLInputElement | null>>([]);
  const chars = Array.from({ length: DIGITS }, (_, i) => value[i] ?? '');
  const setAt = (i: number, char: string) => {
    const next = chars.map((c, j) => (j === i ? char : c)).join('');
    onChange(next);
  };
  return (
    <div className="flex justify-between gap-2" role="group" aria-label="Authenticator code">
      {chars.map((char, i) => (
        <input
          key={i}
          ref={(el) => {
            refs.current[i] = el;
          }}
          value={char}
          inputMode="numeric"
          autoComplete={i === 0 ? 'one-time-code' : 'off'}
          aria-label={`Digit ${i + 1}`}
          maxLength={DIGITS}
          className={`${INPUT} h-12 w-11 text-center font-display text-xl tabular-nums`}
          onChange={(event) => {
            const typed = event.target.value.replace(/\D/g, '');
            if (typed.length > 1) {
              onChange(typed.slice(0, DIGITS));
              refs.current[Math.min(typed.length, DIGITS) - 1]?.focus();
              return;
            }
            setAt(i, typed);
            if (typed) refs.current[i + 1]?.focus();
          }}
          onKeyDown={(event) => {
            if (event.key === 'Backspace' && !char) refs.current[i - 1]?.focus();
          }}
        />
      ))}
    </div>
  );
}

export function VariantC() {
  const [state, formAction, isPending] = useActionState(loginAction, null);
  const [step, setStep] = useState<1 | 2>(1);
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [isRecovery, setIsRecovery] = useState(false);

  return (
    <section className="mx-auto flex min-h-[80vh] max-w-sm flex-col justify-center gap-8">
      <div className="flex items-center justify-between">
        <Brand />
        <span className="text-xs text-muted">Step {step} of 2</span>
      </div>
      <div className="flex gap-1.5" aria-hidden="true">
        <span className="h-1 flex-1 rounded-full bg-accent" />
        <span className={`h-1 flex-1 rounded-full ${step === 2 ? 'bg-accent' : 'bg-rule'}`} />
      </div>

      {step === 1 ? (
        <form
          className="flex flex-col gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            if (password) setStep(2);
          }}
        >
          <h1 className={PAGE_TITLE_CLASS}>Enter your password</h1>
          <input
            type="password"
            aria-label="Password"
            autoComplete="current-password"
            autoFocus
            required
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            className={`${INPUT} px-3 py-3 text-base`}
          />
          <button type="submit" className={`${PRIMARY_BUTTON_CLASS} py-2.5`}>
            Continue
          </button>
        </form>
      ) : (
        <form action={formAction} className="flex flex-col gap-4">
          <h1 className={PAGE_TITLE_CLASS}>
            {isRecovery ? 'Use a recovery code' : 'Check your authenticator'}
          </h1>
          <p className="-mt-2 text-sm text-muted">
            {isRecovery
              ? 'Each recovery code works once.'
              : 'Type the 6-digit code from your authenticator app.'}
          </p>
          <input type="hidden" name="password" value={password} />
          {isRecovery ? (
            <input
              name="code"
              aria-label="Recovery code"
              placeholder="abcde-fghjk"
              autoFocus
              required
              value={code}
              onChange={(event) => setCode(event.target.value)}
              className={`${INPUT} px-3 py-3 font-mono text-base placeholder:text-faint`}
            />
          ) : (
            <>
              <input type="hidden" name="code" value={code} />
              <CodeBoxes value={code} onChange={setCode} />
            </>
          )}
          <button
            type="submit"
            disabled={isPending || (!isRecovery && code.length < DIGITS)}
            className={`${PRIMARY_BUTTON_CLASS} py-2.5`}
          >
            {isPending ? 'Signing in…' : 'Sign in'}
          </button>
          {state && !state.ok && <FieldError message={state.error} />}
          <div className="flex items-center justify-between text-sm">
            <button
              type="button"
              className={GHOST_BUTTON_CLASS}
              onClick={() => {
                setStep(1);
                setCode('');
              }}
            >
              ← Back
            </button>
            <button
              type="button"
              className={LINK_BUTTON_CLASS}
              onClick={() => {
                setIsRecovery(!isRecovery);
                setCode('');
              }}
            >
              {isRecovery ? 'Use authenticator instead' : 'Use a recovery code'}
            </button>
          </div>
        </form>
      )}
    </section>
  );
}

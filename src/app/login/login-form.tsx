'use client';

import { Icon } from '@/components/app-shell/icon';
import { useActionState, useState } from 'react';
import { FieldError, TextField } from '@/components/form';
import { PAGE_TITLE_CLASS } from '@/components/surface';
import { Button } from '@/components/ui/button';
import { isCodeComplete } from '@/lib/code-entry';
import { loginAction } from './actions';
import { CodeBoxes } from './code-boxes';

type Step = 'password' | 'code';

/** Continue and Sign in: full-width primary buttons, as tall as the fields. */
const WIDE_BUTTON = 'min-h-10';

/**
 * Sign in, in two steps: the password, then the authenticator code (one box per digit) or a
 * recovery code. Both go to the server together on the second step, so a wrong password and a
 * wrong code are refused alike.
 */
export function LoginForm() {
  const [state, formAction, isPending] = useActionState(loginAction, null);
  const [step, setStep] = useState<Step>('password');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [isRecovery, setIsRecovery] = useState(false);

  const stepNumber = step === 'password' ? 1 : 2;

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-col gap-3">
        <p className="text-right text-xs text-muted">Step {stepNumber} of 2</p>
        <div className="flex gap-2" aria-hidden="true">
          <span className="h-1 flex-1 rounded-full bg-accent" />
          <span
            className={`h-1 flex-1 rounded-full ${stepNumber === 2 ? 'bg-accent' : 'bg-rule'}`}
          />
        </div>
      </div>

      {step === 'password' ? (
        <form
          className="flex flex-col gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            setStep('code');
          }}
        >
          <h1 className={PAGE_TITLE_CLASS}>Enter your password</h1>
          <TextField
            label="Password"
            type="password"
            autoComplete="current-password"
            autoFocus
            required
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            className="min-h-10 py-2 text-sm"
          />
          <Button type="submit" className={WIDE_BUTTON}>
            Continue
          </Button>
        </form>
      ) : (
        <form action={formAction} className="flex flex-col gap-4">
          <div className="flex flex-col gap-1">
            <h1 className={PAGE_TITLE_CLASS}>
              {isRecovery ? 'Use a recovery code' : 'Check your authenticator'}
            </h1>
            <p className="text-sm text-muted">
              {isRecovery
                ? 'Each recovery code works once.'
                : 'Type the 6-digit code from your authenticator app.'}
            </p>
          </div>
          <input type="hidden" name="password" value={password} />
          {isRecovery ? (
            <TextField
              label="Recovery code"
              name="code"
              placeholder="abcde-fghjk"
              autoComplete="off"
              autoFocus
              required
              value={code}
              onChange={(event) => setCode(event.target.value)}
              className="min-h-10 py-2 font-mono text-sm"
            />
          ) : (
            <>
              <input type="hidden" name="code" value={code} />
              <CodeBoxes value={code} onChange={setCode} />
            </>
          )}
          <Button
            type="submit"
            disabled={isPending || (isRecovery ? code.trim() === '' : !isCodeComplete(code))}
            className={WIDE_BUTTON}
          >
            {isPending ? 'Signing in…' : 'Sign in'}
          </Button>
          {state && !state.ok && <FieldError message={state.error} />}
          <div className="flex items-center justify-between gap-3 text-sm">
            <Button
              type="button"
              variant="ghost"
              onClick={() => {
                setStep('password');
                setCode('');
              }}
            >
              <Icon name="arrowLeft" />
              Back
            </Button>
            <Button
              type="button"
              variant="link"
              onClick={() => {
                setIsRecovery(!isRecovery);
                setCode('');
              }}
            >
              {isRecovery ? 'Use your authenticator instead' : 'Use a recovery code'}
            </Button>
          </div>
        </form>
      )}
    </div>
  );
}

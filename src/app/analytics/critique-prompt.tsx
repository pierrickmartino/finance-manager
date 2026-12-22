'use client';

import { useId, useRef, useState, type RefObject } from 'react';
import {
  DIALOG_CLASS,
  PLACEHOLDER_CLASS,
  PRIMARY_BUTTON_CLASS,
  SECONDARY_BUTTON_CLASS,
  SECTION_TITLE_CLASS,
  WARNING_NOTICE_CLASS,
} from '@/components/surface';
import { useBackdropClose } from '@/components/use-backdrop-close';
import { buildCritiquePromptAction, type CritiquePromptPage } from './actions';
import { usePeriodPending } from './period-pending';

/**
 * The prompt's preview: closed (nothing built, nothing shown), or, open, as the server's answer
 * stands: still building, built, or failed.
 */
type Preview =
  | { kind: 'closed' }
  | { kind: 'building' }
  | { kind: 'ready'; text: string }
  | { kind: 'failed'; error: string };

const CLOSED: Preview = { kind: 'closed' };
const BUILDING: Preview = { kind: 'building' };

/** What a build that never answered (the request lost on the way) says in the preview. */
const UNANSWERED = 'The server did not answer.';

/** The hint beside the button while there is no Transaction to read. */
const NOTHING_TO_CRITIQUE = 'Nothing to critique yet';

/** The button's tooltip: what it opens. */
const OPEN_HINT = 'Copy a prompt asking an AI assistant to critique these figures';

/**
 * The button: its words framed like the Period control beside it (SEGMENTED_CONTROL_CLASS), at the
 * control's height (30px). On a phone it drops its second word, so the header keeps one row.
 */
const OPEN_BUTTON_CLASS =
  'inline-flex shrink-0 items-center justify-center rounded-lg border border-rule px-2.5 py-1.5 text-xs font-medium whitespace-nowrap text-ink-soft hover:bg-sunken hover:text-ink disabled:opacity-40';

/** Why the button waits while a Period change is pending, for a screen reader. */
const WAITING_FOR_PERIOD = 'Waiting for the new Period to load.';

interface CritiquePromptProps {
  /** The page's Period and Card Periods: what the prompt is built over, so it reads the page. */
  page: CritiquePromptPage;
  /**
   * Whether there is a first Transaction (`AnalyticsView.hasTransactions`). With none, the button
   * is disabled and says "Nothing to critique yet", so no empty prompt is ever built.
   */
  hasTransactions: boolean;
}

/**
 * Analytics' Critique prompt (GLOSSARY, ADR-0040): a button in the page's header, beside the
 * Period control, that opens a dialog previewing the prompt read-only, with a Copy button. The
 * server builds the text as the dialog opens (`buildCritiquePromptAction`), over the page's own
 * Period and Card Periods, never on page load. The app never sends it anywhere: Copy puts it on
 * the clipboard, for the reader to paste into the assistant of their choice. While a Period
 * change is pending the button waits, so the prompt never reads the old Period; with no
 * Transaction yet it stays disabled, saying there is nothing to critique. A build that fails, or
 * never answers, says so in the dialog with a Retry, never as an empty preview.
 */
export function CritiquePrompt({ page, hasTransactions }: CritiquePromptProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const request = useRef(0);
  const hintId = useId();
  const waitingId = useId();
  const [preview, setPreview] = useState<Preview>(CLOSED);
  const isPeriodPending = usePeriodPending()?.pendingPreset != null;

  async function build() {
    const id = ++request.current;
    setPreview(BUILDING);
    const result = await buildCritiquePromptAction(page).catch(() => null);
    // A preview closed or opened again meanwhile has asked again: only the latest answer shows.
    if (id !== request.current) return;
    if (result === null) setPreview({ kind: 'failed', error: UNANSWERED });
    else if (result.ok) setPreview({ kind: 'ready', text: result.data });
    else setPreview({ kind: 'failed', error: result.error });
  }

  function open() {
    dialog.current?.showModal();
    void build();
  }

  function close() {
    request.current += 1;
    dialog.current?.close();
    setPreview(CLOSED);
  }

  return (
    <>
      <span className="flex items-center gap-2">
        {!hasTransactions && (
          <span id={hintId} className="text-xs text-muted">
            {NOTHING_TO_CRITIQUE}
          </span>
        )}
        {hasTransactions && isPeriodPending && (
          <span id={waitingId} className="sr-only">
            {WAITING_FOR_PERIOD}
          </span>
        )}
        <button
          type="button"
          className={`touch-target ${OPEN_BUTTON_CLASS}`}
          disabled={isPeriodPending || !hasTransactions}
          title={OPEN_HINT}
          aria-describedby={!hasTransactions ? hintId : isPeriodPending ? waitingId : undefined}
          onClick={open}
        >
          Critique<span className="max-sm:sr-only">&nbsp;prompt</span>
        </button>
      </span>
      <CritiquePromptDialog
        dialog={dialog}
        preview={preview}
        onRetry={() => void build()}
        onClose={close}
      />
    </>
  );
}

interface CritiquePromptDialogProps {
  dialog: RefObject<HTMLDialogElement | null>;
  preview: Preview;
  onRetry: () => void;
  onClose: () => void;
}

/**
 * The preview: a modal `<dialog>` (DIALOG_CLASS), so the page behind is inert and focus stays
 * inside it, Esc or a click on the dimmed page closes it, and focus returns to the button that
 * opened it.
 */
function CritiquePromptDialog({ dialog, preview, onRetry, onClose }: CritiquePromptDialogProps) {
  const titleId = useId();
  const aboutId = useId();
  const backdropClose = useBackdropClose(onClose);
  const previewRef = useRef<HTMLTextAreaElement>(null);
  const text = preview.kind === 'ready' ? preview.text : null;

  return (
    <dialog
      ref={dialog}
      aria-labelledby={titleId}
      aria-describedby={aboutId}
      className={DIALOG_CLASS}
      onClose={onClose}
      {...backdropClose}
    >
      <div className="flex flex-col gap-3">
        <h2 id={titleId} className={SECTION_TITLE_CLASS}>
          Critique prompt
        </h2>
        <p id={aboutId} className="text-sm text-ink-soft">
          Paste it into the AI assistant of your choice. The app sends it nowhere: it carries
          figures and Category names only, never a Transaction, Payee or Bank.
        </p>
        <PreviewBody preview={preview} previewRef={previewRef} onRetry={onRetry} />
        {/* Keyed by the text: a new preview starts unconfirmed. */}
        <CopyRow key={text ?? ''} text={text} previewRef={previewRef} onClose={onClose} />
      </div>
    </dialog>
  );
}

const PREVIEW_CLASS =
  'h-[50dvh] w-full resize-none rounded-md border border-rule bg-sunken p-3 font-mono text-xs leading-relaxed text-ink-soft';

/**
 * The text read-only as it will be copied, a quiet block while it builds, or why it failed, with a
 * Retry that builds it again.
 */
function PreviewBody({
  preview,
  previewRef,
  onRetry,
}: {
  preview: Preview;
  previewRef: RefObject<HTMLTextAreaElement | null>;
  onRetry: () => void;
}) {
  if (preview.kind === 'closed') return null;
  if (preview.kind === 'failed') {
    return (
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <p role="alert" className={`${WARNING_NOTICE_CLASS} min-w-0 flex-1`}>
          The Critique prompt couldn&apos;t be built. {preview.error}
        </p>
        <button type="button" className={SECONDARY_BUTTON_CLASS} onClick={onRetry}>
          Retry
        </button>
      </div>
    );
  }
  if (preview.kind === 'building') {
    return (
      <div role="status" aria-busy="true" className={`${PLACEHOLDER_CLASS} h-[50dvh] w-full`}>
        <span className="sr-only">Building the Critique prompt…</span>
      </div>
    );
  }
  return (
    <textarea
      ref={previewRef}
      readOnly
      aria-label="Critique prompt preview"
      className={PREVIEW_CLASS}
      value={preview.text}
    />
  );
}

interface CopyRowProps {
  text: string | null;
  /** The preview, whose text is selected for the reader to copy when the clipboard refuses. */
  previewRef: RefObject<HTMLTextAreaElement | null>;
  onClose: () => void;
}

/**
 * What Copy did: nothing yet, put the text on the clipboard, or, the clipboard unwritable, left it
 * selected for the reader to copy by hand.
 */
type CopyOutcome = 'none' | 'copied' | 'by-hand';

/** What the row's status says after each outcome: nothing until Copy is pressed. */
const OUTCOME_TEXT: Record<CopyOutcome, string> = {
  none: '',
  copied: 'Copied. Paste it into your AI assistant.',
  'by-hand': 'Press Ctrl/⌘+C to copy.',
};

const OUTCOME_TONE: Record<CopyOutcome, string> = {
  none: 'text-ink',
  copied: 'text-positive',
  'by-hand': 'text-ink',
};

/**
 * Copy, which puts the whole text on the clipboard and says so, then Close. Where the clipboard
 * can't be written (missing on a plain-HTTP address, or refused), it selects the whole preview
 * and says to press Ctrl/⌘+C instead, so copying never fails silently.
 */
function CopyRow({ text, previewRef, onClose }: CopyRowProps) {
  const [outcome, setOutcome] = useState<CopyOutcome>('none');

  async function copy() {
    if (text === null) return;
    try {
      // Missing outside a secure context (plain HTTP), and it may be refused: both reject.
      await navigator.clipboard.writeText(text);
      setOutcome('copied');
    } catch {
      previewRef.current?.focus();
      previewRef.current?.select();
      setOutcome('by-hand');
    }
  }

  return (
    <div className="flex flex-wrap items-center justify-end gap-x-3 gap-y-2">
      {/* One live region, there from the start, so a screen reader hears each change to it. */}
      <p role="status" className={`mr-auto text-sm ${OUTCOME_TONE[outcome]}`}>
        {OUTCOME_TEXT[outcome]}
      </p>
      <button type="button" className={SECONDARY_BUTTON_CLASS} onClick={onClose}>
        Close
      </button>
      <button
        type="button"
        className={PRIMARY_BUTTON_CLASS}
        disabled={text === null}
        onClick={() => void copy()}
      >
        Copy
      </button>
    </div>
  );
}

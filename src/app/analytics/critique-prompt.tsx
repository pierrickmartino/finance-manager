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
import { buildCritiquePromptAction } from './actions';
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

interface CritiquePromptProps {
  /**
   * The page's URL search, its Period and Card Periods (`periodToParams`): what the prompt is
   * built over, so it reads what the page shows.
   */
  search: string;
}

/**
 * Analytics' Critique prompt (GLOSSARY, ADR-0040): a button in the page's header, beside the
 * Period control, that opens a dialog previewing the prompt read-only, with a Copy button. The
 * server builds the text as the dialog opens (`buildCritiquePromptAction`), over the page's own
 * Period and Card Periods, never on page load. The app never sends it anywhere: Copy puts it on
 * the clipboard, for the reader to paste into the assistant of their choice. While a Period
 * change is pending the button waits, so the prompt never reads the old Period.
 */
export function CritiquePrompt({ search }: CritiquePromptProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const request = useRef(0);
  const [preview, setPreview] = useState<Preview>(CLOSED);
  const isPeriodPending = usePeriodPending()?.pendingPreset != null;

  async function open() {
    dialog.current?.showModal();
    const id = ++request.current;
    setPreview(BUILDING);
    const result = await buildCritiquePromptAction(search);
    // A preview closed or opened again meanwhile has asked again: only the latest answer shows.
    if (id !== request.current) return;
    setPreview(
      result.ok ? { kind: 'ready', text: result.data } : { kind: 'failed', error: result.error },
    );
  }

  function close() {
    request.current += 1;
    dialog.current?.close();
    setPreview(CLOSED);
  }

  return (
    <>
      <button
        type="button"
        className={`touch-target ${SECONDARY_BUTTON_CLASS}`}
        disabled={isPeriodPending}
        onClick={() => void open()}
      >
        Copy critique prompt
      </button>
      <CritiquePromptDialog dialog={dialog} preview={preview} onClose={close} />
    </>
  );
}

interface CritiquePromptDialogProps {
  dialog: RefObject<HTMLDialogElement | null>;
  preview: Preview;
  onClose: () => void;
}

/**
 * The preview: a modal `<dialog>` (DIALOG_CLASS), so focus stays inside it, Esc or a click on the
 * dimmed page closes it, and focus returns to the button that opened it.
 */
function CritiquePromptDialog({ dialog, preview, onClose }: CritiquePromptDialogProps) {
  const titleId = useId();
  const isPressOnBackdrop = useRef(false);
  const previewRef = useRef<HTMLTextAreaElement>(null);
  const text = preview.kind === 'ready' ? preview.text : null;

  return (
    <dialog
      ref={dialog}
      aria-labelledby={titleId}
      className={DIALOG_CLASS}
      onClose={onClose}
      onPointerDown={(event) => {
        isPressOnBackdrop.current = event.target === event.currentTarget;
      }}
      onClick={(event) => {
        // The dialog itself is only hit outside its content: on the dimmed page behind.
        if (isPressOnBackdrop.current && event.target === event.currentTarget) onClose();
      }}
    >
      <div className="flex flex-col gap-3">
        <h2 id={titleId} className={SECTION_TITLE_CLASS}>
          Critique prompt
        </h2>
        <p className="text-sm text-ink-soft">
          Paste it into the AI assistant of your choice. The app sends it nowhere: it carries
          figures only, never a Transaction, Payee or Bank.
        </p>
        <PreviewBody preview={preview} previewRef={previewRef} />
        {/* Keyed by the text: a new preview starts unconfirmed. */}
        <CopyRow key={text ?? ''} text={text} previewRef={previewRef} onClose={onClose} />
      </div>
    </dialog>
  );
}

const PREVIEW_CLASS =
  'h-[50dvh] w-full resize-none rounded-md border border-rule bg-sunken p-3 font-mono text-xs leading-relaxed text-ink-soft';

/** The text read-only as it will be copied, a quiet block while it builds, or why it failed. */
function PreviewBody({
  preview,
  previewRef,
}: {
  preview: Preview;
  previewRef: RefObject<HTMLTextAreaElement | null>;
}) {
  if (preview.kind === 'closed') return null;
  if (preview.kind === 'failed') {
    return (
      <p role="alert" className={WARNING_NOTICE_CLASS}>
        {preview.error}
      </p>
    );
  }
  if (preview.kind === 'building') {
    return (
      <div aria-busy="true" className={`${PLACEHOLDER_CLASS} h-[50dvh] w-full`}>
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

/** Copy, which puts the whole text on the clipboard and says so, then Close. */
function CopyRow({ text, previewRef, onClose }: CopyRowProps) {
  const [isCopied, setIsCopied] = useState(false);

  async function copy() {
    if (text === null) return;
    try {
      // Missing outside a secure context (plain HTTP), and it may be refused: both reject.
      await navigator.clipboard.writeText(text);
      setIsCopied(true);
    } catch {
      setIsCopied(false);
      previewRef.current?.select();
    }
  }

  return (
    <div className="flex flex-wrap items-center justify-end gap-x-3 gap-y-2">
      {isCopied && (
        <p role="status" className="mr-auto text-sm text-positive">
          Copied. Paste it into your AI assistant.
        </p>
      )}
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

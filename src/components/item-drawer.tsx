'use client';

import { useRouter } from 'next/navigation';
import {
  createContext,
  useActionState,
  useCallback,
  useContext,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useTransition,
  type FormEvent,
  type ReactNode,
} from 'react';
import type { ParamChanges } from '@/lib/drawer-param';
import type { ActionResult } from '@/server/actions';
import { SECTION_TITLE_CLASS } from './surface';
import { Button } from './ui/button';
import { Drawer, DrawerContent, DrawerDescription, DrawerTitle } from './ui/drawer';
import {
  UnsavedChangesGuard,
  useBackUnasked,
  useConfirmLeave,
  useUnsavedDraft,
} from './unsaved-changes';

/** What a form in an item drawer tells the drawer once its item is created or saved. */
export interface FinishedItem {
  /** Said by the page's status region once the drawer closes: "<Item> <name> added.", "<Item> <name> saved." */
  announce: string;
  /**
   * Query parameters to set (a string) or remove (null) as the drawer closes, such as selecting
   * the new item (`{ bank: id }`). The others are kept.
   */
  params?: ParamChanges;
  /**
   * Goes to the page's URL with the drawer closed, when the page navigates its own way (the
   * Accounts page holds itself as pending, then focuses the new Account). Focus is then the
   * page's to place; without it, the drawer replaces the URL and focus goes back to the button that opened it.
   */
  navigate?: ((href: string) => void) | null;
}

/**
 * The name the footer's "Add and add another" button submits under: a form tells with
 * `isAddAnother` which of the two buttons sent it.
 */
const ADD_ANOTHER_FIELD = 'addAnother';

/** True when the form was sent by the drawer's "Add and add another" button. */
export function isAddAnother(formData: FormData): boolean {
  return formData.get(ADD_ANOTHER_FIELD) !== null;
}

interface ItemDrawerContextValue {
  formId: string;
  /** Closes the drawer after a create or a save, without asking: nothing is left unsaved. */
  finish: (added: FinishedItem) => void;
  /** Says an item was created while the drawer stays open for the next one. */
  announce: (text: string) => void;
  /**
   * False once the item is created or the drawer is closing: whatever the form holds is then no
   * longer unsaved, so leaving asks nothing.
   */
  isEditing: boolean;
  setPending: (isPending: boolean) => void;
  setHasForm: (hasForm: boolean) => void;
}

const ItemDrawerContext = createContext<ItemDrawerContextValue | null>(null);

function useItemDrawerContext(): ItemDrawerContextValue {
  const context = useContext(ItemDrawerContext);
  if (!context)
    throw new Error('An item drawer form must sit inside an AddDrawer or an EditDrawer.');
  return context;
}

/**
 * For a form in an item drawer: `finish` closes the drawer once the item is saved, announcing it
 * and, through `params`, selecting it on the page. After "Add and add another", `announce` says
 * the item was added and the drawer stays open.
 */
export function useItemDrawer(): Pick<ItemDrawerContextValue, 'finish' | 'announce'> {
  const { finish, announce } = useItemDrawerContext();
  return { finish, announce };
}

/**
 * Reads the page's URL the drawer was opened from in the app, while it is open: the URL the page showed,
 * closed, right before the drawer's parameter was pushed onto it (the Add or Edit button's link). Null for a drawer
 * open from the start (a deep link), where no entry of the page's own precedes it in the history.
 */
function useOpenedFrom(isOpen: boolean, closedHref: string): () => string | null {
  const openedFrom = useRef<string | null>(null);
  const lastClosedHref = useRef<string | null>(null);
  useLayoutEffect(() => {
    if (isOpen) {
      openedFrom.current ??= lastClosedHref.current;
      lastClosedHref.current = null;
    } else {
      openedFrom.current = null;
      lastClosedHref.current = closedHref;
    }
  }, [isOpen, closedHref]);
  return useCallback(() => openedFrom.current, []);
}

/** A create's or a save's server action, as `useActionState` calls it. */
type SaveAction<T> = (
  previous: ActionResult<T> | null,
  formData: FormData,
) => Promise<ActionResult<T>>;

/**
 * `useActionState` for an item drawer's form: runs `save` (a create or an edit) and, once it
 * succeeds, closes the drawer with what `finished` says of the item (its announcement, the
 * parameters selecting it). Returns the last result (its error for a `FieldError`), the action for
 * the drawer's form and whether it runs.
 */
export function useDrawerAction<T>(
  save: SaveAction<T>,
  finished: (item: T) => FinishedItem,
): [state: ActionResult<T> | null, action: (formData: FormData) => void, isPending: boolean] {
  const { finish } = useItemDrawer();
  return useActionState(async (previous: ActionResult<T> | null, formData: FormData) => {
    const result = await save(previous, formData);
    if (result.ok) finish(finished(result.data));
    return result;
  }, null);
}

/** The form fields that can take focus as the drawer opens: a picker's button among them. */
const FIELD_SELECTOR = ['input:not([type="hidden"])', 'textarea', 'button[role="combobox"]']
  .map((field) => `form ${field}:not([aria-hidden="true"]):not(:disabled)`)
  .join(', ');

/**
 * Moves focus into the drawer as it opens: to the field marked `data-autofocus`, else the form's
 * first. On a touch screen it goes to the panel itself, so the keyboard doesn't rise over a form
 * not read yet. With no form (a missing prerequisite), the dialog's own first control takes it.
 */
function focusFirstField(event: Event): void {
  const panel = event.currentTarget;
  if (!(panel instanceof HTMLElement)) return;
  const field =
    panel.querySelector<HTMLElement>('[data-autofocus]') ??
    panel.querySelector<HTMLElement>(FIELD_SELECTOR);
  if (!field) return;
  event.preventDefault();
  const isTouch = window.matchMedia('(pointer: coarse)').matches;
  (isTouch ? panel : field).focus({ preventScroll: true });
}

interface ItemDrawerProps {
  /** Whether the page's URL opens it. */
  isOpen: boolean;
  /** The page's URL with it closed, `changes` applied. Keep it stable between renders. */
  closeHref: (changes?: ParamChanges) => string;
  /** The drawer's title and accessible name: "Add Bank", "Edit Rule". */
  title: string;
  submitLabel: string;
  /** A line under the title. */
  description?: ReactNode;
  /** Offers "Add and add another" beside the submit button. */
  canAddAnother?: boolean;
  /** Puts focus back on the page once the drawer has closed. */
  onReturnFocus: () => void;
  /** Where it is drawn: inside the modal `<dialog>` it opens over, else over the page. */
  container?: HTMLElement | null;
  children: ReactNode;
}

/**
 * The drawer an item is created or edited in (ADR-0058), drawn for the Add drawer and the Edit
 * drawer: it comes from the right, a form's width and the screen's full height, the whole width on a
 * phone; its form scrolls inside it, Cancel and the submit button always in view at its foot. The
 * URL opens it. Esc, the dimmed page, a swipe to the right, Cancel and the browser's Back close it,
 * asking "Discard unsaved changes?" first when the form was changed. Saving closes it through
 * `useItemDrawer().finish`, and the page's status region, drawn here, announces it.
 */
export function ItemDrawer(props: ItemDrawerProps) {
  return (
    <UnsavedChangesGuard>
      <ItemDrawerPanel {...props} />
    </UnsavedChangesGuard>
  );
}

function ItemDrawerPanel({
  isOpen,
  closeHref,
  title,
  submitLabel,
  description,
  canAddAnother,
  onReturnFocus,
  container,
  children,
}: ItemDrawerProps) {
  const router = useRouter();
  const confirmLeave = useConfirmLeave();
  const back = useBackUnasked();
  const formId = useId();
  const [isPending, setPending] = useState(false);
  const [hasForm, setHasForm] = useState(false);
  const [announcement, setAnnouncement] = useState('');
  // Said inside the open drawer: the page around it is hidden from assistive technology meanwhile.
  const [drawerAnnouncement, setDrawerAnnouncement] = useState('');
  // Set once the item is created: nothing more is sent until the drawer has closed.
  const [isFinished, setFinished] = useState(false);
  // Set when the page places focus itself once the drawer has closed.
  const hasPageTakenFocus = useRef(false);
  // Closed, it starts afresh the next time it opens.
  if (!isOpen && isFinished) setFinished(false);
  const openedFrom = useOpenedFrom(isOpen, closeHref());

  const close = useCallback(
    (params?: ParamChanges) => {
      setDrawerAnnouncement('');
      const href = closeHref(params);
      // Opened from this very URL in the app: step back to it, so Back has no dead step after.
      if (href === openedFrom()) back();
      else router.replace(href, { scroll: false });
    },
    [router, back, closeHref, openedFrom],
  );

  const context = useMemo<ItemDrawerContextValue>(
    () => ({
      formId,
      finish: ({ announce, params, navigate }) => {
        setAnnouncement(announce);
        setFinished(true);
        if (!navigate) return close(params);
        setDrawerAnnouncement('');
        hasPageTakenFocus.current = true;
        navigate(closeHref(params));
      },
      announce: setDrawerAnnouncement,
      isEditing: isOpen && !isFinished,
      setPending,
      setHasForm,
    }),
    [formId, close, closeHref, isOpen, isFinished],
  );

  function requestClose() {
    if (confirmLeave()) close();
  }

  return (
    <>
      <p role="status" className="sr-only">
        {announcement}
      </p>
      <Drawer
        container={container}
        open={isOpen}
        onOpenChange={(open) => {
          if (!open) requestClose();
        }}
      >
        <DrawerContent
          // Without a description, say so, or Radix warns that the dialog has none.
          {...(description ? {} : { 'aria-describedby': undefined })}
          onOpenAutoFocus={focusFirstField}
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            if (hasPageTakenFocus.current) hasPageTakenFocus.current = false;
            else onReturnFocus();
          }}
        >
          <header className="flex flex-col gap-1 px-4 pt-4 pb-2 sm:px-5">
            <DrawerTitle className={SECTION_TITLE_CLASS}>{title}</DrawerTitle>
            {description && <DrawerDescription>{description}</DrawerDescription>}
          </header>
          <p role="status" className="sr-only">
            {drawerAnnouncement}
          </p>
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
            <div className="px-4 py-3 sm:px-5">
              <ItemDrawerContext value={context}>{children}</ItemDrawerContext>
            </div>
          </div>
          <footer className="border-t border-rule">
            <div
              className={`justify-end gap-2 px-4 pt-3 sm:px-5 pb-[max(0.75rem,env(safe-area-inset-bottom))] ${
                // Three buttons don't fit a phone's width: the submit button takes a row of its own.
                hasForm && canAddAnother ? 'grid grid-cols-[auto_1fr] sm:flex' : 'flex'
              }`}
            >
              <Button type="button" variant="secondary" onClick={requestClose}>
                Cancel
              </Button>
              {hasForm && canAddAnother && (
                <Button
                  type="submit"
                  form={formId}
                  name={ADD_ANOTHER_FIELD}
                  value="1"
                  variant="secondary"
                  disabled={isPending}
                >
                  Add and add another
                </Button>
              )}
              {hasForm && (
                <Button
                  type="submit"
                  form={formId}
                  disabled={isPending || isFinished}
                  className={canAddAnother ? 'col-span-2' : undefined}
                >
                  {submitLabel}
                </Button>
              )}
            </div>
          </footer>
        </DrawerContent>
      </Drawer>
    </>
  );
}

/** A form's values as one string, to tell whether they changed. Files are left out. */
function serialize(form: HTMLFormElement): string {
  return JSON.stringify(
    [...new FormData(form)].filter(
      (entry): entry is [string, string] => typeof entry[1] === 'string',
    ),
  );
}

interface ItemDrawerFormProps {
  /**
   * Runs the create or the edit with the form's values. Called in a transition, so a server action (or a
   * `useActionState` dispatch) fits; call `useItemDrawer().finish` once the item exists, as
   * `useDrawerAction`'s action does.
   */
  action: (formData: FormData) => void | Promise<void>;
  /** True while the action runs: the fields and the submit button are disabled meanwhile. */
  isPending: boolean;
  /** An accessible name for the form, when the drawer's title isn't enough. */
  label?: string;
  /** Leaves required fields to the form's own checks, shown beside them, not the browser's. */
  noValidate?: boolean;
  /** The fields, and a `FieldError` under them for the item's error. */
  children: ReactNode;
}

/**
 * The item's form in an item drawer, submitted by the drawer's footer button. A second click while
 * the action runs sends nothing. The drawer asks before discarding its values once they differ
 * from those it opened with. The fields keep what was typed when the action fails, so the error
 * can be fixed in place.
 */
export function ItemDrawerForm({
  action,
  isPending,
  label,
  noValidate,
  children,
}: ItemDrawerFormProps) {
  const { formId, isEditing, setPending, setHasForm } = useItemDrawerContext();
  const formRef = useRef<HTMLFormElement>(null);
  const [draft, setDraft] = useState<string | null>(null);
  const [changes, setChanges] = useState(0);
  const [isSubmitting, startTransition] = useTransition();
  const isBusy = isPending || isSubmitting;
  useUnsavedDraft(`item-drawer:${formId}`, isEditing ? draft : null, null);

  useLayoutEffect(() => {
    setHasForm(true);
    if (formRef.current) setDraft(serialize(formRef.current));
    return () => setHasForm(false);
  }, [setHasForm]);
  useLayoutEffect(() => setPending(isBusy), [isBusy, setPending]);
  // Read once the change is drawn, not as it happens: a field kept in React state (a Rule's
  // conditions, in a hidden input) only holds its new value after the render.
  useLayoutEffect(() => {
    if (changes > 0 && formRef.current) setDraft(serialize(formRef.current));
  }, [changes]);

  // Disabling the fields while the action runs drops focus. When it fails, focus goes to the field
  // it failed on, else back to where it was.
  const focusedAtSubmit = useRef<HTMLElement | null>(null);
  useEffect(() => {
    const previous = focusedAtSubmit.current;
    if (isBusy || !previous) return;
    focusedAtSubmit.current = null;
    if (!isEditing) return;
    const invalid = formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]');
    if (invalid) invalid.focus();
    else if (document.activeElement === document.body) previous.focus();
  }, [isBusy, isEditing]);

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    // Submitted by hand rather than through `action`, which would reset the fields afterwards,
    // even on an error the user is meant to fix.
    event.preventDefault();
    if (isBusy) return;
    // With the button that sent it, so the form can tell "Add and add another" from Add.
    const formData = new FormData(
      event.currentTarget,
      (event.nativeEvent as SubmitEvent).submitter,
    );
    if (document.activeElement instanceof HTMLElement) {
      focusedAtSubmit.current = document.activeElement;
    }
    startTransition(async () => {
      await action(formData);
    });
  }

  function onChange() {
    setChanges((count) => count + 1);
  }

  return (
    <form
      ref={formRef}
      id={formId}
      aria-label={label}
      noValidate={noValidate}
      aria-busy={isBusy || undefined}
      onSubmit={onSubmit}
      onInput={onChange}
      onChange={onChange}
    >
      <fieldset disabled={isBusy} className="flex flex-col gap-4">
        {children}
      </fieldset>
    </form>
  );
}

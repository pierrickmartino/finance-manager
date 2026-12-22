'use client';

import { usePathname, useRouter, useSearchParams } from 'next/navigation';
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
import { closeAddHref, readAddKind, type AddKind } from '@/lib/add-param';
import type { ActionResult } from '@/server/actions';
import { ADD_BUTTON_ATTRIBUTE } from './add-button';
import { SECTION_TITLE_CLASS } from './surface';
import { Button } from './ui/button';
import { Drawer, DrawerContent, DrawerDescription, DrawerTitle } from './ui/drawer';
import {
  UnsavedChangesGuard,
  useBackUnasked,
  useConfirmLeave,
  useUnsavedDraft,
} from './unsaved-changes';

/** What a form in the Add drawer tells the drawer once its item is created. */
export interface AddedItem {
  /** Said by the page's status region once the drawer closes: "<Item> <name> added." */
  announce: string;
  /**
   * Query parameters to set (a string) or remove (null) as the drawer closes, such as selecting
   * the new item (`{ bank: id }`). The others are kept.
   */
  params?: Readonly<Record<string, string | null>>;
  /**
   * Goes to the page's URL with the drawer closed, when the page navigates its own way (the
   * Accounts page holds itself as pending, then focuses the new Account). Focus is then the
   * page's to place; without it, the drawer replaces the URL and focus goes back to the Add button.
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

interface AddDrawerContextValue {
  formId: string;
  /** Closes the drawer after a create, without asking: nothing is left unsaved. */
  finish: (added: AddedItem) => void;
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

const AddDrawerContext = createContext<AddDrawerContextValue | null>(null);

function useAddDrawerContext(): AddDrawerContextValue {
  const context = useContext(AddDrawerContext);
  if (!context) throw new Error('An Add drawer form must sit inside an AddDrawer.');
  return context;
}

/**
 * For a form in the Add drawer: `finish` closes the drawer once the item is created, announcing it
 * and, through `params`, selecting it on the page. After "Add and add another", `announce` says
 * the item was added and the drawer stays open.
 */
export function useAddDrawer(): Pick<AddDrawerContextValue, 'finish' | 'announce'> {
  const { finish, announce } = useAddDrawerContext();
  return { finish, announce };
}

/**
 * Reads the page's URL the drawer was opened from in the app, while it is open: the URL the page showed,
 * closed, right before `?add=<kind>` was pushed onto it (the Add button's link). Null for a drawer
 * open from the start (a deep link), where no entry of the page's own precedes it in the history.
 */
function useOpenedFrom(
  isOpen: boolean,
  pathname: string,
  searchParams: URLSearchParams,
): () => string | null {
  const openedFrom = useRef<string | null>(null);
  const lastClosedHref = useRef<string | null>(null);
  const href = closeAddHref(pathname, searchParams);
  useLayoutEffect(() => {
    if (isOpen) {
      openedFrom.current ??= lastClosedHref.current;
      lastClosedHref.current = null;
    } else {
      openedFrom.current = null;
      lastClosedHref.current = href;
    }
  }, [isOpen, href]);
  return useCallback(() => openedFrom.current, []);
}

/** A create's server action, as `useActionState` calls it. */
type CreateAction<T> = (
  previous: ActionResult<T> | null,
  formData: FormData,
) => Promise<ActionResult<T>>;

/**
 * `useActionState` for an Add drawer form's create: runs `create` and, once the item exists,
 * closes the drawer with what `added` says of it (its announcement, the parameters selecting it).
 * Returns the create's last result (its error for a `FieldError`), the action for `AddDrawerForm`
 * and whether the create runs.
 */
export function useCreateAction<T>(
  create: CreateAction<T>,
  added: (item: T) => AddedItem,
): [state: ActionResult<T> | null, action: (formData: FormData) => void, isPending: boolean] {
  const { finish } = useAddDrawer();
  return useActionState(async (previous: ActionResult<T> | null, formData: FormData) => {
    const result = await create(previous, formData);
    if (result.ok) finish(added(result.data));
    return result;
  }, null);
}

/** Focuses the page's Add button, where focus goes back to as the drawer closes. */
function focusAddButton(): void {
  document.querySelector<HTMLElement>(`[${ADD_BUTTON_ATTRIBUTE}]`)?.focus();
}

/** The form fields that can take focus as the drawer opens: a picker's button among them. */
const FIELD_SELECTOR = ['input:not([type="hidden"])', 'textarea', 'button[role="combobox"]']
  .map((field) => `form ${field}:not([aria-hidden="true"]):not(:disabled)`)
  .join(', ');

/**
 * Moves focus into the drawer as it opens: to the field marked `data-autofocus`, else the form's
 * first. On a touch screen it goes to the sheet itself, so the keyboard doesn't rise over a form
 * not read yet. With no form (a missing prerequisite), the dialog's own first control takes it.
 */
function focusFirstField(event: Event): void {
  const sheet = event.currentTarget;
  if (!(sheet instanceof HTMLElement)) return;
  const field =
    sheet.querySelector<HTMLElement>('[data-autofocus]') ??
    sheet.querySelector<HTMLElement>(FIELD_SELECTOR);
  if (!field) return;
  event.preventDefault();
  const isTouch = window.matchMedia('(pointer: coarse)').matches;
  (isTouch ? sheet : field).focus({ preventScroll: true });
}

interface AddDrawerProps {
  /** The kind this drawer creates: it is open while the page's URL reads `?add=<kind>`. */
  kind: AddKind;
  /** The drawer's title and accessible name, and its submit button's label: "Add Bank". */
  title: string;
  /** A line under the title saying what the item is. */
  description?: ReactNode;
  /**
   * Offers "Add and add another" beside the submit button, for items entered in batches (Manual
   * transactions): the form, told by `isAddAnother`, keeps the drawer open for the next one.
   */
  canAddAnother?: boolean;
  /**
   * What the drawer holds: an `AddDrawerForm` with the item's fields, or, while a prerequisite is
   * missing, a notice linking to the prerequisite's own Add drawer (then the footer offers only
   * Cancel).
   */
  children: ReactNode;
  /**
   * Query parameters that belong to this drawer (`fromTransaction` for a Rule prefilled from a
   * Transaction): dropped with `?add` as it closes, so opening it again starts afresh.
   */
  ownParams?: readonly string[];
}

/**
 * The Add drawer (GLOSSARY, ADR-0046): the only place an item is created. A bottom sheet on every
 * width, open while the URL reads `?add=<kind>`, its form in a centred `max-w-xl` column that
 * scrolls inside at most 90% of the screen, Cancel and the submit button always in view at its
 * foot. Esc, the dimmed page, a swipe down, Cancel and the browser's Back close it, asking
 * "Discard unsaved changes?" first when the form was changed; closing drops `?add` and keeps the
 * other parameters, and focus goes back to the Add button. A create closes it through
 * `useAddDrawer().finish`, and the page's status region, drawn here, announces the new item.
 * Place it once per kind on the page, beside its `AddButton`.
 */
export function AddDrawer(props: AddDrawerProps) {
  return (
    <UnsavedChangesGuard>
      <AddDrawerSheet {...props} />
    </UnsavedChangesGuard>
  );
}

function AddDrawerSheet({
  kind,
  title,
  description,
  canAddAnother,
  children,
  ownParams,
}: AddDrawerProps) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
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
  const isOpen = readAddKind(searchParams) === kind;
  // Closed, it starts afresh the next time it opens.
  if (!isOpen && isFinished) setFinished(false);
  const openedFrom = useOpenedFrom(isOpen, pathname, searchParams);

  /** The page's URL with the drawer closed: its own parameters dropped, `params` applied. */
  const closedHref = useCallback(
    (params?: AddedItem['params']) => {
      const dropped = Object.fromEntries((ownParams ?? []).map((name) => [name, null]));
      return closeAddHref(pathname, searchParams, { ...dropped, ...params });
    },
    [pathname, searchParams, ownParams],
  );
  const close = useCallback(
    (params?: AddedItem['params']) => {
      setDrawerAnnouncement('');
      const href = closedHref(params);
      // Opened from this very URL in the app: step back to it, so Back has no dead step after.
      if (href === openedFrom()) back();
      else router.replace(href, { scroll: false });
    },
    [router, back, closedHref, openedFrom],
  );

  const context = useMemo<AddDrawerContextValue>(
    () => ({
      formId,
      finish: ({ announce, params, navigate }) => {
        setAnnouncement(announce);
        setFinished(true);
        if (!navigate) return close(params);
        setDrawerAnnouncement('');
        hasPageTakenFocus.current = true;
        navigate(closedHref(params));
      },
      announce: setDrawerAnnouncement,
      isEditing: isOpen && !isFinished,
      setPending,
      setHasForm,
    }),
    [formId, close, closedHref, isOpen, isFinished],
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
            else focusAddButton();
          }}
        >
          <header className="mx-auto flex w-full max-w-xl flex-col gap-1 px-4 pt-3 pb-2">
            <DrawerTitle className={SECTION_TITLE_CLASS}>{title}</DrawerTitle>
            {description && <DrawerDescription>{description}</DrawerDescription>}
          </header>
          <p role="status" className="sr-only">
            {drawerAnnouncement}
          </p>
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
            <div className="mx-auto w-full max-w-xl px-4 py-3">
              <AddDrawerContext value={context}>{children}</AddDrawerContext>
            </div>
          </div>
          <footer className="border-t border-rule">
            <div
              className={`mx-auto w-full max-w-xl justify-end gap-2 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] ${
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
                  {title}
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

interface AddDrawerFormProps {
  /**
   * Runs the create with the form's values. Called in a transition, so a server action (or a
   * `useActionState` dispatch) fits; call `useAddDrawer().finish` once the item exists, as
   * `useCreateAction`'s action does.
   */
  action: (formData: FormData) => void | Promise<void>;
  /** True while the create runs: the fields and the submit button are disabled meanwhile. */
  isPending: boolean;
  /** An accessible name for the form, when the drawer's title isn't enough. */
  label?: string;
  /** Leaves required fields to the form's own checks, shown beside them, not the browser's. */
  noValidate?: boolean;
  /** The fields, and a `FieldError` under them for the create's error. */
  children: ReactNode;
}

/**
 * The item's form in the Add drawer, submitted by the drawer's footer button. A second click while
 * the create runs sends nothing. The drawer asks before discarding its values once they differ
 * from those it opened with. The fields keep what was typed when the create fails, so the error
 * can be fixed in place.
 */
export function AddDrawerForm({
  action,
  isPending,
  label,
  noValidate,
  children,
}: AddDrawerFormProps) {
  const { formId, isEditing, setPending, setHasForm } = useAddDrawerContext();
  const formRef = useRef<HTMLFormElement>(null);
  const [draft, setDraft] = useState<string | null>(null);
  const [changes, setChanges] = useState(0);
  const [isSubmitting, startTransition] = useTransition();
  const isBusy = isPending || isSubmitting;
  useUnsavedDraft(`add-drawer:${formId}`, isEditing ? draft : null, null);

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

  // Disabling the fields while the create runs drops focus. When it fails, focus goes to the field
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

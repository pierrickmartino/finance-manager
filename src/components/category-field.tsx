'use client';

import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { Icon } from '@/components/app-shell/icon';
import { CategoryPicker } from '@/components/bulk-edit/dock-pickers';
import { POPOVER_CLASS } from '@/components/surface';
import type { CategoryGroup } from '@/server/services/categories';

interface CategoryFieldProps {
  /** The button's id, which the field's label names. */
  id: string;
  /** The name the Category's id submits under; blank for Unclassified. */
  name: string;
  groups: CategoryGroup[];
  defaultValue: string;
  /** Shown in place of a Category while the field is off (a split Transaction's "Split (2)"). */
  disabledLabel: string | null;
  /** After a pick, with the picked Category's id. */
  onPick: (categoryId: string) => void;
}

/**
 * A Category as a form field, picked with the Bulk edit dock's searchable picker (F11): one
 * control for setting a Category, whether on many Transactions or on one. The button shows
 * the Category; it opens the picker under it, where typing narrows the list, Enter takes the
 * first match and Escape closes it, back to the button.
 */
export function CategoryField({
  id,
  name,
  groups,
  defaultValue,
  disabledLabel,
  onPick,
}: CategoryFieldProps) {
  const [value, setValue] = useState(defaultValue);
  const [isOpen, setIsOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const current = groups.flatMap((group) => group.categories).find((c) => c.id === value);

  const close = (): void => {
    setIsOpen(false);
    trigger.current?.focus();
  };
  const pick = (categoryId: string): void => {
    setValue(categoryId);
    close();
    onPick(categoryId);
  };

  // A press anywhere else closes the picker, as the dock's do.
  useEffect(() => {
    if (!isOpen) return;
    const onPointerDown = (event: PointerEvent): void => {
      const target = event.target as Node;
      if (!panel.current?.contains(target) && !trigger.current?.contains(target)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, [isOpen]);

  const onPanelKeyDown = (event: KeyboardEvent<HTMLDivElement>): void => {
    if (event.key !== 'Escape') return;
    // Closes the picker only: the drawer's own Escape (its dialog's cancel) must not run.
    event.preventDefault();
    event.stopPropagation();
    close();
  };

  return (
    <div className="relative">
      {/* A disabled field is not submitted, so saving leaves a split Transaction's alone. */}
      <input type="hidden" name={name} value={value} disabled={disabledLabel !== null} />
      <button
        ref={trigger}
        id={id}
        type="button"
        disabled={disabledLabel !== null}
        aria-haspopup="dialog"
        aria-expanded={isOpen}
        onClick={() => setIsOpen(!isOpen)}
        className="flex w-full items-center justify-between gap-2 rounded-md border border-rule-strong bg-surface px-3 py-1.5 text-left text-sm font-normal disabled:opacity-60"
      >
        <span className={`truncate ${current ? '' : 'text-ink-soft'}`}>
          {disabledLabel ?? current?.name ?? 'Unclassified'}
        </span>
        <Icon name="chevronDown" className="h-4 w-4 shrink-0 text-muted" />
      </button>
      {isOpen && (
        <div
          ref={panel}
          role="dialog"
          aria-label="Choose a Category"
          onKeyDown={onPanelKeyDown}
          className={`${POPOVER_CLASS} absolute inset-x-0 top-full z-20 mt-1 flex flex-col gap-2`}
        >
          <CategoryPicker
            groups={groups}
            onApply={(edit) => pick(edit.changes.categoryId ?? '')}
            onClear={() => pick('')}
          />
        </div>
      )}
    </div>
  );
}

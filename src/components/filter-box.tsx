'use client';

import type { ReactNode } from 'react';
import { GHOST_BUTTON_CLASS } from './surface';
import { FILTER_BOX_CLASS } from './toolbar';
import { Input } from './ui/input';
import { useTypedFilter, type TypedFilter } from './use-typed-filter';

interface FilterBoxProps {
  /** What it filters, as its accessible name says it: "Filter Tags". */
  label: string;
  /** Said in the empty field, when more than the label: what the filter reads. */
  placeholder?: string;
  /** The page the form submits to without JavaScript, with its hidden fields as `children`. */
  action: string;
  filter: TypedFilter;
  children?: ReactNode;
}

/** A list's filter box, first in its `Toolbar`. Leaving the field commits it, so a click comes after. */
export function FilterBox({ label, placeholder, action, filter, children }: FilterBoxProps) {
  const { query, type, commit } = filter;
  return (
    <form
      role="search"
      action={action}
      onSubmit={(event) => {
        event.preventDefault();
        commit();
      }}
      className={`flex items-center gap-1 ${FILTER_BOX_CLASS}`}
    >
      {children}
      <Input
        type="search"
        name="q"
        value={query}
        onChange={(event) => type(event.target.value)}
        onBlur={commit}
        placeholder={`${placeholder ?? label}…`}
        aria-label={label}
        className="min-w-0 flex-1"
      />
      {query && (
        <button type="button" onClick={() => type('')} className={GHOST_BUTTON_CLASS}>
          Clear
        </button>
      )}
    </form>
  );
}

interface UrlFilterBoxProps extends Omit<FilterBoxProps, 'filter'> {
  /** The filter in the URL. */
  query: string;
  hrefOf: (query: string) => string;
}

/** A filter box over a list the server filters: the list follows the URL as typing rests. */
export function UrlFilterBox({ query, hrefOf, ...box }: UrlFilterBoxProps) {
  return <FilterBox {...box} filter={useTypedFilter(query, hrefOf)} />;
}

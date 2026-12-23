'use client';

import { GHOST_BUTTON_CLASS } from '@/components/surface';
import { Input } from '@/components/ui/input';
import { LocationFields } from './form-location';
import type { PayeesPageLocation } from './location';
import type { MapFilter } from './use-map-filter';

interface PayeeFilterProps {
  location: PayeesPageLocation;
  filter: MapFilter;
}

/** The map's filter. Leaving the field commits it, so a click on a tile comes after it. */
export function PayeeFilter({ location, filter: { query, type, commit } }: PayeeFilterProps) {
  return (
    <form
      role="search"
      action="/payees"
      onSubmit={(event) => {
        event.preventDefault();
        commit();
      }}
      className="flex w-full items-center gap-1 sm:w-72"
    >
      <LocationFields location={location} omit={['q', 'payee']} />
      <Input
        type="search"
        name="q"
        value={query}
        onChange={(event) => type(event.target.value)}
        onBlur={commit}
        placeholder="Filter Payees…"
        aria-label="Filter Payees"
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

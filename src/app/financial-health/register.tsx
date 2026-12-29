'use client';

import { type KeyboardEvent, type ReactElement, type ReactNode, useId, useState } from 'react';
import {
  DATA_HEAD_CLASS,
  DATA_NUMBER_HEAD_CLASS,
  DATA_WIDE_CLASS,
  DataTable,
} from '@/components/data-table';
import { GROUP_LABEL_CLASS, SEGMENT_CLASS, SEGMENTED_CONTROL_CLASS } from '@/components/surface';
import { Toolbar } from '@/components/toolbar';
import type { FinancialHealth } from '@/lib/financial-health/indicator';
import {
  firstRowId,
  isRowIn,
  REGISTER_FILTERS,
  type RegisterFilter,
  type RegisterGroup,
  registerOf,
} from '@/lib/financial-health/register';
import { RegisterPane } from './register-pane';
import { REGISTER_COLUMNS, RegisterTableRow, ROW_BUTTON_ATTRIBUTE } from './register-row';
import { useIsWide } from './use-is-wide';

interface FilterControlProps {
  groups: readonly RegisterGroup[];
  filter: RegisterFilter;
  onFilter: (filter: RegisterFilter) => void;
}

/** Which rows show, each choice with how many it keeps. */
function FilterControl({ groups, filter, onFilter }: FilterControlProps): ReactElement {
  const rows = groups.flatMap((group) => group.rows);
  return (
    <div role="group" aria-label="Show" className={`${SEGMENTED_CONTROL_CLASS} max-sm:flex-wrap`}>
      {REGISTER_FILTERS.map(({ id, label }) => (
        <button
          key={id}
          type="button"
          aria-pressed={id === filter}
          onClick={() => onFilter(id)}
          className={`touch-target ${SEGMENT_CLASS[id === filter ? 'on' : 'off']}`}
        >
          {label}{' '}
          <span className="tabular-nums">{rows.filter((row) => isRowIn(row, id)).length}</span>
        </button>
      ))}
    </div>
  );
}

/** The row the up and down arrow keys lead to from the row button in focus; null at an end. */
function rowButtonBeside(event: KeyboardEvent<HTMLElement>): HTMLElement | null {
  const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
  if (!step || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return null;
  const buttons = [
    ...event.currentTarget.querySelectorAll<HTMLElement>(`[${ROW_BUTTON_ATTRIBUTE}]`),
  ];
  const from = buttons.indexOf(event.target as HTMLElement);
  return from === -1 ? null : (buttons[from + step] ?? null);
}

const TABLE_HEAD = (
  <>
    <th className={DATA_HEAD_CLASS}>Financial indicator</th>
    <th className={`${DATA_NUMBER_HEAD_CLASS} ${DATA_WIDE_CLASS}`}>Before</th>
    <th className={DATA_NUMBER_HEAD_CLASS}>Value</th>
    <th className={`${DATA_NUMBER_HEAD_CLASS} ${DATA_WIDE_CLASS}`}>Change</th>
  </>
);

interface RegisterProps {
  health: FinancialHealth;
  /** The page's foot: under the table, not the grid, so the pane keeps its place to the end. */
  children: ReactNode;
}

/**
 * Every Financial indicator in one table, by dimension, with the open one worked out in a pane
 * beside it (ADR-0063). With the room for a pane one row is always open, the one telling the most
 * important Financial insight first; without, rows open under themselves and all start closed.
 */
export function Register({ health, children }: RegisterProps): ReactElement {
  const readingId = useId();
  const isWide = useIsWide();
  const [filter, setFilter] = useState<RegisterFilter>('all');
  const [pickedId, setPickedId] = useState<string | null>(null);

  const groups = registerOf(health);
  const indicators = health.dimensions.flatMap((dimension) => dimension.indicators);
  const shown = groups
    .map(({ dimension, rows }) => ({ dimension, rows: rows.filter((row) => isRowIn(row, filter)) }))
    .filter(({ rows }) => rows.length > 0);
  const isShown = shown.some(({ rows }) => rows.some(({ id }) => id === pickedId));
  const fallbackId = isWide ? firstRowId(shown, health.insights[0]?.rule) : null;
  const openId = isShown ? pickedId : fallbackId;
  const openGroup = shown.find(({ rows }) => rows.some(({ id }) => id === openId));
  const openRow = openGroup?.rows.find(({ id }) => id === openId);

  const onOpen = (id: string) => setPickedId(!isWide && id === openId ? null : id);
  const onKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    const next = rowButtonBeside(event);
    if (!next) return;
    event.preventDefault();
    next.focus();
    if (isWide) setPickedId(next.getAttribute(ROW_BUTTON_ATTRIBUTE));
  };

  return (
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_24rem] xl:grid-cols-[minmax(0,1fr)_28rem]">
      <div className="flex min-w-0 flex-col gap-3" onKeyDown={onKeyDown}>
        <Toolbar>
          <FilterControl groups={groups} filter={filter} onFilter={setFilter} />
        </Toolbar>
        {health.insights.length === 0 && (
          <p className="text-sm text-muted">No rule found anything to report over this Period.</p>
        )}
        <DataTable label="Financial indicators" empty="No Financial indicator." head={TABLE_HEAD}>
          {shown.flatMap(({ dimension, rows }) => [
            <tr key={dimension.id} className="bg-paper">
              <th
                scope="rowgroup"
                colSpan={REGISTER_COLUMNS}
                className={`px-3 pt-4 pb-1.5 text-left ${GROUP_LABEL_CLASS}`}
              >
                {dimension.label}
              </th>
            </tr>,
            ...rows.map((row) => (
              <RegisterTableRow
                key={row.id}
                {...{ row, dimension, indicators, readingId }}
                isOpen={row.id === openId}
                isInPlace={!isWide}
                onOpen={() => onOpen(row.id)}
              />
            )),
          ])}
        </DataTable>
        <div className="mt-7">{children}</div>
      </div>
      {isWide && openRow && openGroup && (
        <RegisterPane
          key={openRow.id}
          id={readingId}
          row={openRow}
          dimension={openGroup.dimension}
          indicators={indicators}
        />
      )}
    </div>
  );
}

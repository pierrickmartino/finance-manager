/** The app bar's controls (docs/design-system/pages.md, "The app shell"). */

const BAR_ICON_BUTTON_BASE =
  'grid h-8 w-8 shrink-0 place-items-center rounded-md pointer-coarse:h-11 pointer-coarse:w-11';
const BAR_IDLE = 'text-ink-soft hover:bg-sunken hover:text-ink';

/** A square icon button or link: `on` is the current page's link, `off` any other. */
export const BAR_ICON_BUTTON_CLASS = {
  on: `${BAR_ICON_BUTTON_BASE} bg-accent-tint text-accent-ink`,
  off: `${BAR_ICON_BUTTON_BASE} ${BAR_IDLE}`,
} as const;

/** A crumb, and the search's button: text on the bar, `sunken` on hover or while its menu is open. */
export const BAR_BUTTON_CLASS =
  'flex h-8 min-w-0 items-center gap-2 rounded-md px-2 text-sm hover:bg-sunken aria-expanded:bg-sunken pointer-coarse:h-11';

/**
 * A search box over its list, in a panel it fills: the line under it turns to the accent on focus,
 * where the global outline would be cut off by the panel's edge.
 */
export const PANEL_COMMAND_CLASS =
  '[&_[data-slot=command-input]]:outline-none! [&_[data-slot=command-input-wrapper]]:has-focus-visible:border-accent-ink';

/** A page's link in the Pages menu, by state, as `BAR_ICON_BUTTON_CLASS`. */
const MENU_LINK_BASE =
  'flex w-full items-center min-h-8 gap-2 rounded-md px-2 py-1 text-sm pointer-coarse:py-3';
export const MENU_LINK_CLASS = {
  on: `${MENU_LINK_BASE} bg-accent-tint font-medium text-accent-ink`,
  off: `${MENU_LINK_BASE} ${BAR_IDLE}`,
} as const;

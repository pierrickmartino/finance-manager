/**
 * A row of the timeline: the Tag, its track, its amount. On a phone the track takes the whole
 * second line. Shared by the axis and every lane, so a month stands at one place in all of them.
 */
export const LANE_GRID_CLASS =
  'grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 sm:grid-cols-[11rem_minmax(0,1fr)_9rem]';
/** The track's cell in it. */
export const TRACK_CELL_CLASS =
  'col-span-2 row-start-2 sm:col-span-1 sm:col-start-2 sm:row-start-1';
/** Marks a lane's row, where pointing reads a month; its open detail is not part of it. */
export const LANE_ROW_ATTRIBUTE = 'data-lane-row';

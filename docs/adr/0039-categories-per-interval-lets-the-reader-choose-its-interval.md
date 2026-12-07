---
status: accepted
---

# Categories per interval lets the reader choose its Interval

ADR-0016 made the grain follow the Period's length, with no grain to choose, and rejected a separate grain switch because of pairs such as "Rolling 30 days by Year" that answer nothing. That still holds for Analytics. The Categories per interval critique (issue #405, F31) found its own page hurt by it. All time switches to quarters, then years, on its own, so a reader who wants twelve months of a Category over several years cannot get them. The table is the page, scrolls both ways, and holds its names and answers in view (#405, step 4), so a wide table no longer reads badly here.

- **A Month · Quarter · Year toggle**, beside the table's key, kept in the URL as `interval` (`intervalFromParams`, `categoriesPerIntervalHref`). With none chosen, the grain still follows the Period's length.
- **It offers only Intervals that split the Period into two or more** (`offeredIntervals`), which answers ADR-0016's objection: "Last 30 days by year" is never offered. With a single offer the toggle is not drawn. A choice the Period does not offer is set aside, so the table reads as the length gives, but the URL keeps the choice for the next Period.
- **It survives a Period change and a Drill-down**: the Period control keeps it in its links and its More form, and a Drill-down's origin carries it (`originInterval`), so the way back returns to the same split.
- **A pick is read as a Period change is** (ADR-0035): the old figures stay up, dimmed, until the new split arrives.

## Considered Options

- **A toggle on Analytics too.** Not done: its Cards share the page's Period and are read at a glance; ADR-0016 stands there.
- **Every Interval always offered.** Rejected: a single column has no complete Interval, so no average and no shading, and answers nothing.
- **Day and week.** Not offered: as in ADR-0016, an engine change for figures that say little per Category.

## Consequences

- Month over All time can be many columns wide; the table scrolls inside its tile as it already does.
- The Average and the shading follow the split chosen: an average per complete quarter when quarters are chosen.

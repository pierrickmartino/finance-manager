---
status: accepted
---

# The trail is the navigation, and one search covers everything

The shell was a sidebar listing every page, with no breadcrumb, as the page's own title said where you were. It took 240px from pages that are mostly wide charts and dense tables, said nothing below the page level, and offered no way across: from one Account to the next meant going back to the list. Finding something by name meant knowing which page holds it. We decided that one bar over the page holds the whole navigation. Its breadcrumbs are menus: the first opens every page, the next the items beside the open one. A search over pages, items, Transactions and actions opens from the bar or with `Ctrl K`, and previews a result before it is opened.

The design was chosen from three working prototypes (commit `9576529`).

## Considered Options

- **A bar over the page, the sidebar kept, with a search field always open (Bar over the page).** Not chosen: on a top-level page its breadcrumbs repeat both the sidebar and the title, and the page loses height as well as width.
- **One control that is the breadcrumbs at rest and a search of where you are once typed in (Address line).** Not chosen: it keeps the sidebar, and what a search covers depends on where it is opened.
- **Every crumb only a menu.** Rejected: with the back links gone, going up from an Account would take two clicks. A crumb before the last is a link, its menu on an arrow beside it.
- **Send every Transaction's text to the browser and search there, as the prototype did with the newest 500.** Rejected: older ones would be missing. Names are few, so the browser holds them; Transactions are searched on the server.

## Consequences

- Going to another page takes two clicks where the sidebar took one, or `Ctrl K` and its name. Every page gains the sidebar's width.
- The mobile drawer is gone: a phone has the same bar and the same menu.
- Pages under another drop their back link ("← Accounts"), as the trail leads there. Links that return to a list or a page as it stood ("← Transactions", "Back to Analytics") stay, and so does an Import preview's to its Account, which the trail can't name.
- The names of every item are read on each full page load and after each server action that refreshes the page, in one query, streamed so the page never waits on them. Until they arrive the trail names the page only.
- What sticks to the top of a page sticks under the bar, by `--bar-height`.
- The search asks two new routes, `/api/search` and `/api/search/preview`. Both need a session.
- ADR-0012's still group is now the bar (`app-bar`), and its back links are the trail's.

---
status: accepted
---

# The Accounts page reads by time

The Accounts page was a master / detail: the Accounts by Bank on the left, the selected one's facts and three earlier balances on the right, on a date typed in a field. It answered "what do I hold" and needed a request for each other day, and it never showed how Net worth got where it is. We decided that the page leads with the history of its total, three years of month ends, under two handles: the playhead, holding the date shown, and the date it is compared with. Every balance on the page is the playhead's day's, and every change runs from the compared date to it.

The whole timeline is read once (`listNetWorthLines`), so moving a handle asks nothing of the server. Both dates are in the URL (`?date=`, `?since=`), written once a handle rests, so a reload, a link and the way back from an Account find the same days. The date field stays, to type a day exactly: any day typed becomes a point of the timeline.

The detail pane is gone, and a row opens its Account. What the pane alone held moved to the row: the change since a date, the CHF value with its FX rate, and the file import.

The design was chosen from three working prototypes (commit `9f26d8a`).

## Considered Options

- **A balance sheet of blocks sized by value (Balance sheet).** Not chosen: it shows what Net worth is made of, but compares badly, as a Real Estate and its loan dwarf every Account.
- **One table with sparklines and changes, regrouped and sorted in place (Statement).** Not chosen: the densest way to compare Accounts, but it says little about when a change came.
- **Keep the detail pane beside the timeline.** Rejected: with changes and dates in the rows, it repeated the Account's own page, one click away.
- **Ask the server for each date.** Rejected: a drag would lag or show balances of another day than the handle's.

## Consequences

- The chart is drawn through month ends (and the picked days): a peak within a month is not on it. The Account's own tiles show the days.
- An Account not open on a date reads "Not open yet", never zero, and the timeline starts where something is first held.
- A date from long ago is on the timeline without the month ends all the way back to it.
- The page no longer remembers a selected Account. `?account=` only marks the one just created.
- Replay moves the playhead from the compared date to today. Nothing moves as the page loads, and under reduced motion there is no Replay and every change is instant.

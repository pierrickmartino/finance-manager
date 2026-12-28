---
status: accepted
---

# A breakdown's ring holds the Comparison period inside it

Income by Category and Spending by Category said each Category's change as a small signed amount between its amount and its share. The reader saw that Car went down by 780, but not what it was before, nor how the mix had shifted, and what had stopped altogether was hidden behind "None now (1)". A prototype on the Analytics page set three other drawings beside that one (commit e24601c, `?variant=`).

- **A second, thinner ring stands inside the Period's**: the same parts, in the same order and tones, over the Comparison period. What has nothing now closes it as one part.
- **The list states both amounts, each with its share**, instead of the change. The change shows in the hole for the part pointed at or focused, and is always in the row's accessible name. The Card's own change stays under its title.
- **Both rings draw in the ramp**, whichever way the money moved. Spending's reds are dropped: five shades of one red were hard to follow from one ring to the other, and red says "bad" in this app, which spending is not. Capital movements keeps its reds, as its bars set money out against money in.

## Considered Options

- **A bar per Category with a mark where it stood then.** Not taken: it shows size and change on one scale, but loses the parts of a whole.
- **Categories ranked by how much they moved, between the total then and the total now.** Not taken: it explains the change best, but not where the money goes, and the largest Category can come last.

## Consequences

- On a touch screen a row opens its Transactions, so the change of one Category is read there from its two amounts.
- The list is wider, so it stands beside the rings from `@lg` instead of `@md`, and the rings take two fifths of the Card instead of half.

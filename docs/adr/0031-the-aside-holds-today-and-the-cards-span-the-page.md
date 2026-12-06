---
status: accepted (amends ADR-0030's layout: Per interval's Cards no longer stand under the spine alone)
---

# Analytics' aside holds what stands today, and the Cards span the page

After ADR-0030, Analytics' right column held only Recent transactions: empty for about 500px beside the spending insight, then for about 1,350px beside the Cards, which stayed squeezed into the spine's two thirds. Profit per interval's table needed 862px at 1440px wide and had 719px, so it still scrolled.

- **The aside holds what stands today, whatever the Period**: Recent transactions, then Account balances. Neither reads the Period, so they belong together beside the statement that does. Account balances, standing there on its own rather than under a group's heading, titles itself h2.
- **Under the spine and the aside, the Cards take the page's full width, under one heading, "Over the Period"**: Spending by Category beside Income vs. expense, then Profit per interval across the whole page, where its table fits every month without scrolling. The "Balances and categories" and "Per interval" headings go: with Account balances in the aside, they no longer said anything the Cards' own titles didn't.
- **Profit per interval leaves out its Capital row when nothing in the Period is booked to Capital**, as its Unclassified row already did: a row of dashes said nothing.
- **Where the table still scrolls (a phone, a narrow Card), its hidden side fades out** (`useScrollFade`, `src/components/scroll-fade.ts`), so a table cut at the Card's edge reads as one that scrolls.
- **Every placeholder stands at about its section's loaded height** (`PLACEHOLDER_BLOCK_CLASS`, `src/app/analytics/page-grid.ts`), shared by the skeleton and the page's own placeholders, so nothing under a section moves when it arrives.
- **On a phone, Profit and loss drops the Comparison period's amount column** and keeps the change, which is what a reader scans for; the change's spoken name still carries the amount it compares with.

## Considered Options

- **Keep the groups and their headings, and let them span the page.** Rejected: the right column beside the spending insight would stay empty, and Account balances, which reads no Period, would stay among Cards that do.
- **Move the spending insight into the aside.** Rejected: a third of the page is too narrow for its twelve bars and its sentence.

## Consequences

- The aside ends about 250px above the spine at 1440px wide (977px against 1,230px): the aside is the shorter column, as an aside should be.
- The page is about 590px shorter at 1440px wide.

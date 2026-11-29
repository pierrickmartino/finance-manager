---
status: accepted
---

# Dashboards and Widgets are removed; Analytics is the only report page

Analytics became the landing page (ADR-0015) and grew to cover everything the starter Dashboard showed, read over one Period with Drill-downs on every figure. Custom Widgets, Dashboards and Edit mode were no longer used, but they still cost a query builder, a grid editor, setup seeding and two tables to maintain. So we removed them: no Dashboards, Widgets, Standalone Widgets or Edit mode, and their stored rows are dropped. Analytics is the only report page. Drill-downs stay as they are, at their own address instead of under Widgets. This supersedes ADR-0007, ADR-0009 and ADR-0010.

## Consequences

- What Analytics shared with Dashboards (its Cards, the overview cards, the chart palette, the Drill-down page) moves out of the Dashboard and Widget code and is owned by Analytics and Drill-downs.
- Bringing custom reports back later means building them again; nothing of the old model is kept.

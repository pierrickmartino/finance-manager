---
status: accepted
---

# The Tax file uses the tax authority's rates and is never frozen

The Tax file converts foreign amounts at Tax FX rates, entered by hand once per Tax year and Currency, not at the ECB's daily FX rates used everywhere else (ADR-0002). A return is expected to use the tax authority's own rates: a yearly average for what moved, and the 31 December rate for balances and debts. The file is also worked out from the current data each time it is opened, and no filed version is stored. The export the user saved is the record of what was filed.

## Considered Options

- **Use the app's FX rates.** Rejected as the rule, kept as the fallback: until a Tax FX rate is entered, the file uses the FX rate and says so.
- **Fetch the tax authority's rates.** Rejected: a few figures a year do not justify another outside source to maintain.
- **Freeze a copy once filed.** Rejected: it would be a second source of truth, disagreeing with the Transactions it claims to list.

## Consequences

- Tax file totals in a foreign Currency differ slightly from Analytics for the same year. The file shows the original amounts and the rate used.
- Reclassifying an old Transaction, or changing a Category's Tax group, changes how past Tax years read.

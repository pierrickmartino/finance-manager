---
status: accepted (amended by ADR-0062: the prompt also carries Financial health, over the page's Period)
---

# The Critique prompt is copied, never sent

The reader can ask an AI assistant to critique the household's finances. The app does not call any assistant: it builds a Critique prompt from Analytics as read and the reader copies it into the assistant of their choice (ChatGPT, Claude or any other). The reader, not the app, decides that the data leaves, and to whom. The prompt carries figures only: Key figures with their Comparison period, Profit and loss, the spending insight, income by Category, spending by Category and Capital movements by Category, each amount with its change against the Comparison period, Capital movements by Interval, Account balances today in CHF, and the per-Interval figures, each with the Period it was read over, in whole francs. It never carries a Transaction, a Payee, a Bank, an IBAN or an account number. Income vs. expense day by day is left out: over a long Period it is thousands of rows, and the per-Interval figures already carry its trend.

## Considered Options

- **Call an assistant's API from the server.** Rejected: it needs keys, cost handling and outbound calls, and a self-hosted finance app would send the household's figures to a vendor on its own.
- **A deep link that opens the assistant with the prompt filled in** (`chatgpt.com/?q=…`). Rejected: it works for one vendor only, URL length limits cut off long prompts, and the figures would end up in URLs and browser history.
- **Include Recent transactions and Payees.** Rejected: Payees and individual Transactions identify the household's providers and habits far more than the totals do, and the critique doesn't need them.

## Consequences

- The text is built on the server, from the same Analytics readings and the same Period and Card Period parameters as the page, when the reader opens the preview, so its figures match what the page shows.
- The changes by Category are the Cards' own, read once for both: the prompt has no reads of its own for them. They are left out, with the reason, when the Transactions cover too little of the Comparison period (ADR-0032). The prompt lists each Category with nothing now and something then; the Card sums them in one row.
- The reader sees the whole text, read-only, before copying it. Changes to the request are made in the assistant after pasting.
- `navigator.clipboard` works only over HTTPS or on localhost, so on a plain-HTTP self-hosted address the preview selects its whole text and asks the reader to copy it with the keyboard.
- Financial health is the last section, read over the page's Period from its own page's service. It ignores Card Periods and says so. The service writes its texts for the prompt with every Account, Mortgage, Real Estate, Life policy and Pension asset called by its kind ("An Account has no Import yet"), as its reasons name them on the page. Categories keep their names, as in the other sections.
- A Data confidence reason about the household's data (an Account, a Mortgage, a Valuation, the FX rates) that several figures or insights share is told once, in a "Data confidence references" list at the head of Financial health, and cited by its number: "Partial (DC-1 ×2)", the count being the holdings it applies to. Told in full under each figure, the same few sentences on out-of-date Accounts were most of the section. A reason given in one place only stays there, in full, as do a figure's own reasons (no Income over the Period), Unclassified money, whose amount depends on the dates, and the reasons of the rules not checked.
- The preamble is fixed and in English; no part of it can be set in the app.
- Capital is booked rarely, so a Category's Capital movements in one Interval are often a single Transaction's amount. They are kept all the same, as an assistant needs them to tell a one-off purchase from a steady drain: they name an Interval, never a date, a Payee or a Bank.

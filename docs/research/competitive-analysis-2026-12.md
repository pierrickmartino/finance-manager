# Competitive analysis and feature discovery, December 2026

## Executive summary

Finance Manager should not become a budgeting app, and it should not chase bank synchronisation. Its strengths are a reconciled record, correct Transfers, honest CHF reporting and mortgage tracking. The best opportunities finish the household picture and use the data already held.

1. **Remove the last manual ledger first.** Cler was typed by hand because the v1 spec said it had no export. It does offer a CSV, and the app now imports it (R1).
2. **Net worth was incomplete for a Swiss household; R2 now fills the gap.** Pension fund assets had no place in the model, and 3a balances counted as Liquid assets although they are locked. Insurance and pension claims are 40% of Swiss household financial assets ([SNB, end of 2024](https://www.snb.ch/public/asset/en/www-snb-ch/publications/communication/press-releases/2025/pre_20250428_1/publications0_en/pre_20250428.en.pdf)) (R2).
3. **Tax was the strongest Swiss opportunity; R3 now covers it.** The app already held most of the figures a tax return asks for, and the Tax file now gathers them for one Tax year. Among the products reviewed, only BudgetHub was found to offer a Swiss tax file (R3).
4. **The home-ownership tax reform takes effect on 1 January 2029.** That makes maintenance before then, and the choice between repaying and refinancing, worth modelling. No reviewed product was found to do this (R4, R8).
5. **The "no forecasting" rule is too broad.** Adding up commitments already recognised is arithmetic on recorded facts, not budgeting. It deserves a narrow exception (R10).
6. **Bank synchronisation is a poor investment today.** Of your banks, only UBS was confirmed on the Swiss platform. The one EU account sees about five movements a year.
7. **One defect was found and is now fixed.** Tag totals ignored Tags set on Split lines (commit `9828649`).

**Recommended order:** R1, R2, R3 and R4 are built. Next come R5 and the savings rate.

### How far to trust this

- The app review comes from the code, spec, glossary, ADRs and issues. The Tag defect was reproduced with a temporary test.
- Market claims come from web searches run on 21 December 2026. This environment blocked direct access to the vendor and government pages, so claims rest on search extracts of the linked pages. No competitor was used hands-on.
- "Not found" means the search did not show it. It does not mean the product lacks it.
- Scores are product judgement for one known user, not survey results.
- Tax and pension points are inputs to a product decision, not advice. Confirm them at the official source before relying on them.

## 1. The application today

The user is one person doing an unhurried weekly or monthly desk review for a household with accounts at BCGE, UBS, Cler, Crédit Agricole and Viseca.

| Stage | What exists |
| --- | --- |
| Import | CAMT.053, OFX, UBS CSV and Viseca CSV, with preview, deduplication, reconciliation and undo |
| Trust | Completeness check, Gaps, Statement balances, append-only History |
| Classify | Ordered Rules, suggested Rules, suggestions from look-alike Transactions, Splits, bulk edit, Transfers |
| Read | Net worth, Profit and loss, FX effect, Valuation effect, Drill-downs, Categories per interval |
| Follow | Recurring payments with Price increase and Missed states, Attention items |
| Borrow | Mortgages, Tranches, Effective rate, Pledged 3a, Real Estate, Equity, Loan-to-value |
| Declare | Tax file for one Tax year: Tax groups, Mortgage interest, 3a contributions, balances and debts, with CSV and print |
| AI | A Critique prompt the user copies; the app sends nothing |
| Protect | Self-hosted, password and TOTP, encrypted backups |

Several ideas common in other products already exist here and are not proposed: subscription detection, price-rise alerts, classification suggestions, property equity, and a figures-only AI export.
Recurring payment recognition has known weaknesses, though, described in issue #329.

### Overlap with existing issues

This report extends work already in the tracker rather than replacing it. Issues #330 and #345 were closed on 22 December 2026; the others are open.

| Issue | Covers | Relation |
| --- | --- | --- |
| #345 | Gaps against other apps: bank sync, API or MCP, Sankey, mobile, investments | This report recommends an answer for each except the Sankey chart, which adds a view but no new answer |
| #98 | Projecting the current year from averages | R10 is a stricter alternative, built from recognised commitments |
| #97 | Natural-language questions | R11 could serve this without a model inside the app |
| #329, #330 | Missed subscriptions, duplicates and unclassified groups | Prerequisites for trusting R10; rank them above it |

At the time of the review, R1 to R9 and R12 to R14 were not found as open issues.

### Friction and gaps in the current journey

| Finding | Evidence | Leads to |
| --- | --- | --- |
| Resolved: Cler movements were typed by hand | v1 spec, "Sample status", before issue #500 | R1 |
| Resolved: an Account with Transactions could not gain an Import format, even if it never had one | `src/server/services/accounts/index.ts`, before issue #500 | R1 |
| One file per upload, started from each Account | `src/app/imports/import-file-form.tsx` | R5 |
| Resolved: 3a counted in Liquid assets; pension fund assets had no home | `GLOSSARY.md`, "Liquid assets", before issue #490 | R2 |
| Resolved: Tag totals were per Currency, all-time, with only three top Categories | `src/server/services/tags/activity.ts`, before issue #507 | R4 |
| Yearly recurring cost is known, but not when it falls due | v1 spec, "Out of Scope" | R10 |

### Defect, fixed: Tag totals missed Split lines

**Status:** fixed on 21 December 2026 in commit `9828649`, with tests for a Tag on a Split line and on a split Transaction.

`getTagActivity` read `transaction_tag` but not `split_line_tag`. The test split CHF 400 and tagged one CHF 300 line "Renovation". The Tag reported one Transaction but no totals, dates or Categories. The splits spec (story 15) says only that part should count under the Tag. Analytics' report query already handled both. R4 has since replaced `getTagActivity` with that query.

Two related defects in the Transactions list were fixed on 22 December 2026. Its Tag filter missed Tags set on Split lines (issue #506). Under a Tag or Payee filter, its totals counted a split Transaction whole instead of only the matching lines (issue #514).

### Check: CAMT.053 version change

SIX's [2026 cash management guidelines](https://www.six-group.com/dam/download/banking-services/standardization/sps/ig-cash-management-sps-2026-en.pdf) use camt.053.001.08, valid from 14 November 2026. The app's fixtures describe BCGE as exporting version .04. No BCGE switch date was found.

The parser already reads the .08 party and status layout. The remaining risk is duplicates: about 12% of BCGE entries have no bank reference and are identified by a hash that includes the description (ADR-0003). If the description changes with the version, overlapping entries may look new. When the first .08 file arrives, import a period that overlaps the last one and inspect the preview before committing.

## 2. Competitors

| Product | Type and price found | Relevant strengths | Lesson |
| --- | --- | --- | --- |
| [Actual Budget](https://actualbudget.org/blog/release-26.12.0/) | Open source, self-hosted | EU bank sync for all users, custom reports, API keys, [experimental balance forecast](https://actualbudget.org/blog/release-26.6.0/) | [Multi-currency remains unfinished](https://actualbudget.org/docs/budgeting/multi-currency/); this app is ahead |
| [Firefly III](https://docs.firefly-iii.org/explanation/firefly-iii/about/introduction/) | Open source, self-hosted | Broad API, webhooks, [attachments](https://docs.firefly-iii.org/references/firefly-iii/changelog/), CAMT import | Openness lets others extend it |
| [Sure](https://docs.sure.am/) | Open source, self-hosted | Optional AI, [MCP server](https://docs.sure.am/development/mcp), [recurring items](https://docs.sure.am/features/recurring-transactions), [loans and property](https://github.com/we-promise/sure/releases) | Closest self-hosted rival in breadth |
| [Ghostfolio](https://ghostfol.io/en/features) | Open source, with paid hosting | Portfolio analysis, experimental MCP | Investment tracking is a product of its own |
| [Lunch Money](https://lunchmoney.app/pricing) | $10 a month, or $60 to $150 a year | 160+ currencies, shared budgets, [developer API](https://lunchmoney.app/developers) | A small product can win on depth |
| [PocketSmith](https://my.pocketsmith.com/plans) | About $10 to $27 a month, billed yearly; page may be old | [Daily balance forecasts and scenarios](https://learn.pocketsmith.com/calendar--forecasting/6a6X8SseDAXwf8ZqYunJuU/scenarios-everything-you-need-to-know-about-scenarios-in-pocketsmith/6a6X8SseDAQ8gWy6LCbMW8) | Reference for looking ahead |
| [Monarch](https://www.monarch.com/pricing) | $99.99 a year; Plus $199.99 | [Shared views by owner](https://www.monarch.com/blog/shared-views), forecasting, [MCP, read-only by default](https://help.monarch.com/hc/en-us/articles/50207234679956-Monarch-MCP-Connector) | Reference for households and AI permissions |
| [Finary](https://finary.com/en/pricing) | Free tier; paid prices conflict between sources | Wealth view, family mode, [MCP with separate consent for transactions](https://help.finary.com/en/articles/16335735-using-the-finary-mcp-with-my-ai-assistant-claude-chatgpt-perplexity-mistral) | Separate figures from transactions when sharing with AI |
| [Finanzguru](https://finanzguru.de/) | Free; [Plus from €0.99 a week](https://hilfe.finanzguru.de/de/articles/1509506) | Contract detection feeds the forecast | Recurring payments become useful when projected |
| [BlueBudget](https://www.bluebudget.ch/en/support) | Free start; premium price not found | Swiss bank sync through bLink | Swiss sync exists, but coverage and fees vary |
| [BudgetHub](https://budgethub.ch/) | Free; CHF 69 a year, family CHF 119 | File import including camt.053, receipts, shared hubs, [Swiss tax file](https://budgethub.ch/steuerdossier) | Closest Swiss rival: also works without a bank login |
| [PostFinance multibanking](https://www.postfinance.ch/en/about-us/media/newsroom/postfinance-launches-multibanking-for-private-customers.html) | Free | Accounts from other Swiss banks in the bank's app | Seeing all balances together is becoming free |

### Feature matrix

**Y** documented, **P** partial, experimental or community-built, **N** absent, **?** not found. PostFinance is left out because it only shows and manages accounts.

| Capability | This app | Actual | Firefly | Sure | Ghostfolio | Lunch Money | PocketSmith | Monarch | Finary | Finanzguru | BlueBudget | BudgetHub |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Self-hosted | Y | Y | Y | Y | Y | N | N | N | N | N | N | N |
| Bank connection | N | Y | Y | Y | ? | Y | Y | Y | Y | Y | Y | N |
| Several currencies | Y | N | Y | ? | Y | Y | Y | ? | ? | ? | ? | Y |
| Recurring payments | Y | P | Y | Y | ? | Y | ? | Y | ? | Y | ? | ? |
| Looking ahead | N | P | P | P | ? | ? | Y | Y | Y | Y | ? | Y |
| Property and loans | Y | ? | ? | Y | ? | ? | ? | Y | Y | ? | ? | ? |
| Shared household | N | ? | ? | Y | ? | Y | ? | Y | Y | ? | ? | Y |
| Receipts or attachments | N | ? | Y | P | ? | ? | Y | Y | ? | ? | ? | Y |
| AI assistant or connector | P | ? | ? | Y | P | P | ? | Y | Y | ? | ? | Y |
| Swiss tax preparation | P | ? | ? | ? | ? | ? | ? | ? | ? | ? | ? | Y |

The matrix leaves out reconciliation, Gap detection, the FX effect and Tranche tracking. The research did not test competitors on them, so they are strengths of this app but not proven advantages.

Swiss tax preparation is partial for this app because the Tax file (R3) gathers figures but, by choice, does not list deductions or cantonal rules.

## 3. What the market means for this app

**Swiss bank access is voluntary.** Private multibanking [launched in November 2025](https://www.six-group.com/en/newsroom/media-releases/2025/20251125-multibanking-launch.html) on SIX's bLink. In December 2025 the federal finance department [saw no need for state measures](https://www.sif.admin.ch/de/newnsb/Vp9zKJ-CEftGQHbL9xXbb). SIX's [provider table](https://docs.blink.six-group.com/docs/services/account-and-payment-services/service-provider-offering/) lists UBS for private customers; BCGE and Cler were not confirmed.

**EU rules will not solve it either.** The Commission [listed its Financial Data Access proposal for withdrawal](https://www.openbankingtracker.com/blog/state-of-fida-financial-data-access-regulation) in November 2026. File import remains a sound foundation.

**AI is moving from chat inside the app to connectors.** Monarch, Finary, Sure and Ghostfolio let the user's own assistant read their data. That is closer to ADR-0040 than a built-in chatbot, because the user chooses the assistant. The data still reaches that provider under its terms.

**Swiss rules create specific needs:**

- From 1 January 2029, tax on imputed rental value ends, along with the federal, cantonal and communal deduction for maintenance ([Federal Council](https://www.admin.ch/de/newnsb/yGTqBPowRqyVh0zPokW-q)). Interest deductions largely end for owner-occupiers, with exceptions for rented property and first-time buyers ([Raiffeisen](https://www.raiffeisen.ch/rch/de/wissen/wohnen/aktuelle-diskussion-eigenmietwert.html)).
- Since 2026, a missed 3a contribution from 2025 onwards can be bought back within ten years, under conditions ([BSV](https://faq.bsv.admin.ch/de/3-saeule/einkaeufe-saeule-3a/wie-lange-zurueck-sind-einkaeufe-die-saeule-3a-moeglich)).
- Under *tiers garant*, the patient receives the medical bill and the insurer reimburses them later ([BAG](https://www.bag.admin.ch/fr/assurance-maladie-lessentiel-en-bref)).

## 4. Prioritised recommendations

Each criterion runs from 1 (low) to 5 (high). For complexity, 5 is hardest.

**Score = 2 × user value + 2 × strategic alignment + differentiation − complexity.** The maximum is 24. Value and alignment count double because a feature for one user has to be used and has to fit. The score informs the priority; dependencies and dates can change the order.

| ID | Recommendation | Value | Differentiation | Alignment | Complexity | Score | Priority |
| --- | --- | --- | --- | --- | --- | --- | --- |
| R1 | Import Cler files | 5 | 1 | 5 | 1 | 20 | Built |
| R2 | Pension assets and locked wealth | 4 | 4 | 5 | 2 | 20 | Built |
| R3 | Swiss tax-year file | 5 | 4 | 4 | 3 | 19 | Built |
| R4 | Tag report for projects | 4 | 2 | 5 | 2 | 18 | Built |
| R5 | Import several files at once | 4 | 2 | 5 | 2 | 18 | P1 |
| R7 | Expected reimbursements | 4 | 4 | 4 | 3 | 17 | P2 |
| R8 | Mortgage decision comparison | 4 | 5 | 4 | 4 | 17 | P2 |
| R6 | Savings rate and year review | 3 | 1 | 5 | 1 | 16 | P2 |
| R9 | 3a contribution room | 3 | 4 | 4 | 2 | 16 | P2 |
| R10 | Committed payments ahead | 5 | 3 | 3 | 3 | 16 | P2 |
| R11 | Read-only AI connector | 3 | 4 | 3 | 3 | 13 | P3 |
| R12 | Account holder | 3 | 2 | 3 | 2 | 12 | P3 |
| R13 | Attachments | 3 | 2 | 3 | 3 | 11 | P3 |
| R14 | Long-range projection | 3 | 3 | 2 | 5 | 8 | Not now |

### R1. Import Cler files

**Status:** built on 22 December 2026 (issue #500, `docs/specs/cler-import.md`, ADR-0049). Cler is imported from its CSV, which has a balance on every row, but no IBAN or bank reference. Rows already typed by hand are linked to their Manual transactions in the preview. The text below is the original recommendation.

- **Feature:** Check Cler e-banking for a CSV or camt.053 export. If there is one, let an Account that has no Import format gain one after it has Transactions. Use the existing CAMT parser, or add a Cler CSV layout.
- **Problem:** Cler is typed by hand, and the monthly time target excludes it.
- **Added value:** Less typing, fewer errors, and statement balances if camt.053 is available.
- **References:** [Importly's Bank Cler guide](https://importly.ch/en/blog/import-bank-cler-statement), a third-party source aimed at accounting users. No official Cler page was found.
- **Complexity:** Low with camt.053; moderate for a new CSV layout.
- **Priority:** P1, now built. Do the check before writing code. If no export exists, paste-in entry of several rows is the fallback.
- **Design challenge:** ADR-0003 fixes the format because Fingerprints differ between formats. Manual transactions have no Fingerprint, so that reason does not cover moving from no format to one. The preview already treats matching Manual transactions as possible duplicates.

### R2. Pension assets and locked wealth

**Status:** built on 22 December 2026 (issue #490, ADR-0048). The text below is the original recommendation. What was built:

- 3a balances count as Locked, apart from Liquid assets.
- Pension fund and vested-benefits values are entered by date, for each Holder. They stay out of Net worth and appear in a separate figure, Net worth including pension.
- Life policies were added to the scope. They count in Net worth at their surrender value, and changes in that value appear in the Valuation effect.
- An Attention item asks for a new certificate when a value is more than 15 months old.

- **Feature:** Record pension fund and vested-benefits balances by date, entered from the yearly certificate. Split assets into available and locked, with 3a on the locked side. Show Net worth with and without pension assets.
- **Problem:** A large part of household wealth is missing, and money that cannot be spent appears as Liquid assets.
- **Added value:** A truthful answer to both "what are we worth?" and "what could we use now?"
- **References:** Finary and Monarch combine several asset types in one wealth view. Swiss pension support was not confirmed in either.
- **Complexity:** Low to moderate. Dated values can follow the Valuation pattern.
- **Priority:** P1, now built.
- **Design challenge:** The definition of Liquid assets at the time of the review was misleading. Keep the headline Net worth comparable over time by adding pension assets as a separate figure first. Any change in value also needs its own line, as ADR-0045 did for property.

### R3. Swiss tax-year file

**Status:** built on 25 December 2026 (issue #541, ADR-0057). The text below is the original recommendation, with its boundary updated to the settled decisions. What was built, on the Tax file page:

- The user names their own Tax groups and marks Categories with them. Each group has a total in CHF for the chosen Tax year, and Categories with no Tax group are listed too.
- Mortgage interest and 3a contributions per Holder have their own sections, and no amount counts twice.
- Balances and debts are listed at 31 December. 3a Accounts, 3a Life policies and Pension assets are left out of them.
- Each Tax group, Mortgage interest and 3a contribution total opens the Transactions behind it.
- The page first says what is incomplete in the year's data, including a missing Tax FX rate. Until that rate is entered, the ECB rate is used.
- The file downloads as a CSV, one row per amount, and prints as a summary. It is worked out each time it is opened, and no filed version is stored.

Before filing, check three points against the official guide for the canton: which exchange rates apply, leaving 3a and Pension assets out of wealth, and declaring interest per Account.

- **Feature:** Mark Categories with a Tax group. For a Tax year, list each group's total with its Transactions, plus year-end balances, debts, mortgage interest and 3a contributions. Export it as CSV and a printable page.
- **Problem:** The same figures are searched for again every year, across several banks and two currencies.
- **Added value:** Faster preparation, fewer missed deductions and a trail from every total to its Transactions.
- **References:** [BudgetHub's tax file](https://budgethub.ch/steuerdossier) covers deductions for the federal government and 26 cantons.
- **Complexity:** Moderate if limited to collecting figures.
- **Priority:** P1, now built, in time for the 2026 return.
- **Boundary:** Do not calculate tax or decide what is deductible. Those rules vary by canton and change yearly. It converts at Tax FX rates entered by hand, not at the ECB rates used elsewhere (ADR-0057). Bank certificates remain the official evidence.

### R4. Tag report for projects

**Status:** built on 22 December 2026 (issue #507). The text below is the original recommendation. What was built, on the Tags page:

- Each Tag has one total in CHF over a chosen Period, All time by default, with the money out and money in behind it.
- Every Category's net is listed, largest cost first, and a trend covers the Tag's own dates.
- Each of these figures opens the Transactions behind it.
- The list shows each Tag's total and can put the largest spend first.
- Transfers are not counted. The page says how many tagged Transfer sides are left out, and how many Transactions have no FX rate yet.

- **Feature:** Give each Tag a CHF total, a breakdown by Category, a trend over a chosen Period and Drill-downs.
- **Problem:** "What did the renovation cost?" currently needs an export or manual addition.
- **Added value:** A complete cost for renovations, trips or vehicles.
- **References:** Actual's [custom reports](https://actualbudget.org/docs/reports/custom-reports/) allow flexible grouping. One good Tag report meets the need without bringing back Widgets (ADR-0023).
- **Complexity:** Low to moderate; the report query already understands Tags on lines.
- **Priority:** P1, now built.
- **Boundary:** It does not separate work paid before 2029: a Period always ends today (ADR-0021). Tax-year totals belong to R3.

### R5. Import several files at once

- **Feature:** Drop all the month's files in one place. Match each to its Account by IBAN where the file has one, and ask when it does not. Show one preview per file, then commit together.
- **Problem:** Each file starts from its own Account page, so effort grows with every Account.
- **Added value:** A shorter routine at the start of every review.
- **References:** BudgetHub detects bank layouts and columns on import. Actual can now [sync linked accounts at a chosen interval](https://actualbudget.org/blog/release-26.11.0/). This aims for similar convenience without handing over credentials.
- **Complexity:** Low to moderate. Viseca files have no IBAN and need a remembered choice.
- **Priority:** P1.
- **Boundary:** Keep the preview. It protects the reconciled record.

### R6. Savings rate and year review

- **Feature:** Show Profit divided by income for the Period, beside its Comparison period. Add a year page with complete years side by side, the largest Category changes and new or ended Recurring payments.
- **Problem:** The app shows amounts, but not what share of income was kept, and it has no yearly summary.
- **Added value:** One comparable measure and a natural yearly close.
- **References:** No competitor evidence was gathered. This is proposed because the figures already exist.
- **Complexity:** Low for the rate; low to moderate for the page.
- **Priority:** P2; the rate alone is a quick win.
- **Boundary:** State the rate without a target or praise. Show nothing when income is zero, and explain that Capital is excluded.

### R7. Expected reimbursements

- **Feature:** Mark an expense, or a Split line, as awaiting reimbursement. Link the refund when it arrives. List open amounts and raise an Attention item after a chosen delay.
- **Problem:** Medical bills, work expenses and shared costs are paid first and recovered later. A forgotten claim is lost money.
- **Added value:** Money recovered, and health costs shown net of insurance.
- **References:** No reviewed competitor was confirmed to do this. The need comes from Swiss *tiers garant*, not from another product.
- **Complexity:** Moderate. One refund may cover several bills, or only part of one after the deductible.
- **Priority:** P2. First count last year's reimbursements; if there were few, a Tag is enough.

### R8. Mortgage decision comparison

- **Feature:** For a Tranche nearing maturity, compare refinancing, partial repayment and indirect amortisation. The user enters the offered rates. Show interest cost, Net debt, remaining available assets and sensitivity to a rate change, before and after 2029.
- **Problem:** The app warns that a Tranche matures within six months but does not help decide what to do.
- **Added value:** Mortgages carry the largest single decisions the app touches.
- **References:** Finary offers a [loan calculator](https://finary.com/en/calculatrice-mensualites), and its Goals [do not model repayment schedules](https://help.finary.com/en/articles/15483905-predict-becomes-goals). No reviewed product was found to combine actual Swiss Tranches, pledged 3a and the 2029 change.
- **Complexity:** High. SARON Tranches store only the margin, so the reference rate needs a manual entry or a new source.
- **Priority:** P2, sooner if a Tranche matures within two years.
- **Boundary:** Use a user-entered marginal tax rate, show every assumption and do not recommend an option.

### R9. 3a contribution room

- **Feature:** For each person, show this year's 3a contributions against the maximum, and unused years that may be bought back.
- **Problem:** Unused room is easy to miss across several 3a Accounts, and buy-backs now make past years matter.
- **Added value:** A clear view before the year-end deadline.
- **References:** No reviewed competitor was confirmed to track this. Rules: [BSV](https://faq.bsv.admin.ch/de/3-saeule/einkaeufe-saeule-3a/ab-wann-ist-ein-einkauf-die-saeule-3a-moeglich) and the [federal tax circular](https://www.estv.admin.ch/dam/de/sd-web/yQgKmvu80LEr/dbst-ks-2025-1-018a-dv-de.pdf).
- **Complexity:** Low to moderate. The Tax file (R3) already counts each Holder's 3a contributions for a Tax year. The yearly limits, kept as dated data, and the unused years remain.
- **Priority:** P2.
- **Act now, by hand:** The maximum with a pension fund is CHF 7,258 for 2026 and [CHF 7,373 for 2027](https://www.blog.alpian.com/de/education/saeule-3a-maximalbetrag-2027). Payments for 2026 generally need to be credited by 31 December.

### R10. Committed payments ahead

- **Feature:** A twelve-month view of expected Recurring payments by month, with the total and the unusually heavy months. A later step can add recurring income and the lowest expected balance per Account.
- **Problem:** Yearly premiums, taxes and quarterly interest arrive together. The app knows the pattern but shows only a yearly cost.
- **Added value:** Enough notice to keep cash in the right Account.
- **References:** PocketSmith, Finanzguru and Monarch all look ahead. Actual added an experimental forecast in 2026.
- **Complexity:** Moderate; higher once balances are projected.
- **Priority:** P2, after issue #329. A payment the app fails to recognise would be missing from the view, and a total that is too low misleads. Start with commitments only.
- **Design challenge:** The spec forbids adding expected payments into future cash flow. Replace that with a narrower rule: show only what recorded patterns imply, label it as expected, exclude it from every recorded figure and set no targets. This needs a new ADR.

### R11. Read-only AI connector

- **Feature:** An optional MCP server, off by default, that lets the user's own assistant read selected figures. The default scope matches the Critique prompt: no Transactions, Payees or Banks. Transactions would need a separate, expiring permission.
- **Problem:** The Critique prompt is a snapshot, so each follow-up question needs another copy.
- **Added value:** Free-form questions without building or paying for a chatbot.
- **References:** Monarch defaults to read-only but cannot limit access by account. Finary separates wealth data from transactions. Sure offers a self-hosted version.
- **Complexity:** Moderate, mostly security.
- **Priority:** P3, after confirming that the Critique prompt is used often.
- **Design challenge:** This extends ADR-0040 and needs a new ADR. It adds a public way in that does not use TOTP. Require revocable short-lived tokens, rate limits, an access log and no write tools. Text in bank descriptions could also try to instruct the assistant, which is another reason to keep Transactions out by default.

### R12. Account holder

- **Feature:** Record whether an Account belongs to one person or both, and filter balances by holder.
- **Status:** partly covered by R2. A Holder can be named on a 3a Account, a Pension asset or a Life policy, and the Tax file (R3) lists 3a contributions per Holder. Other Accounts and filtering by Holder remain.
- **Problem:** 3a limits and pension assets are personal, but the app had no concept of a person.
- **Added value:** Supports R2, R3 and R9, and gives each partner a clear picture.
- **References:** Monarch's shared views label accounts and transactions by owner.
- **Complexity:** Low to moderate.
- **Priority:** P3 alone; bring it forward with R9.
- **Boundary:** This is a label, not a login. Build multi-user access only if a second person asks to use the app.

### R13. Attachments

- **Feature:** Attach a PDF or photo to a Transaction, or store a link to where the document is kept.
- **Problem:** Tax and renovation figures often need an invoice as proof.
- **Added value:** Evidence next to the amount.
- **References:** Firefly III, PocketSmith, Monarch and BudgetHub.
- **Complexity:** Moderate. Files enlarge backups and add upload risks.
- **Priority:** P3. R3 was built without documents, so begin with a document reference on a Transaction. Skip receipt scanning; itemised receipts are not a need shown by this app's use.

### R14. Long-range projection

- **Feature:** Project Net worth over many years from stated assumptions about income, spending, property and returns.
- **Problem:** Retirement and major purchases depend on more than next year's payments.
- **Added value:** Useful for occasional large decisions.
- **References:** PocketSmith, Monarch Plus and Finary.
- **Complexity:** High.
- **Priority:** Not now. Reconsider once R2, R8 and R10 are in use. Before that, the result would look exact while leaving out important assets.

## 5. What not to build

| Idea | Decision | Reason |
| --- | --- | --- |
| Envelope budgets, goals and streaks | Reject | Conflicts with the product's purpose; issue #216 was closed as not planned |
| bLink connection | Watch | Only UBS confirmed for these banks; access terms for a private self-hosted app were not established |
| EU bank sync for Crédit Agricole | Reject for now | [Personal use is possible](https://enablebanking.com/docs/faq/) through Enable Banking, but the account has about five movements a year and coverage was not confirmed |
| AI classification | Reject | Rules and look-alike suggestions already do this, predictably and privately |
| Built-in chatbot | Reject | Adds keys, cost and outbound data; R11 is the better route |
| Full portfolio tracking | Reject | Issue #215 was closed as not planned. Use Ghostfolio beside this app and record a dated total here |
| Native mobile app | Reject | The main task is a desk review on a laptop |
| Custom dashboards | Reject | Built once and removed for lack of use (ADR-0023) |

Global search was tracked in issue #196, closed on 24 December 2026, so it is not scored here.

## 6. Roadmap

### Quick wins

1. Done: fix Tag totals for Split lines (`9828649`).
2. Done: import the Cler CSV (R1, issue #500).
3. Done: separate locked from available assets and add pension balances (R2, issue #490).
4. Done: Tag report (R4, issue #507).
5. Import several files at once (R5).
6. Savings rate (first part of R6).

**Success looks like:** no typed ledger if an export exists, the whole monthly import under the existing ten-minute target, and pension wealth visible.

### Mid-term enhancements

1. Done: Tax file, ready for the 2026 return (R3, issue #541).
2. Account holder with 3a contribution room (R12, R9), before the end of 2027.
3. Committed payments ahead (R10), after issue #329 and its ADR.
4. Expected reimbursements (R7), if last year's count justifies it.
5. Year review (rest of R6).

**Success looks like:** every tax figure traces to its Transactions, and no large recurring payment comes as a surprise.

### Long-term innovations

1. Mortgage decision comparison (R8), timed to the next Maturity date and well before 2029.
2. Read-only AI connector (R11), if the Critique prompt proves useful.
3. Attachments (R13), if document references are not enough.
4. Long-range projection (R14), only on evidence of need.

**Success looks like:** the app informs a real refinancing decision, with every assumption visible.

## 7. Decisions needed from the owner

1. Answered on 22 December 2026: Cler e-banking offers a CSV, and R1 uses it.
2. May the "no forecasting" rule be narrowed as described in R10?
3. Do two people in the household hold 3a or pension assets? R2 added Holders for these. If so, R9 can now be built for each person.
4. When does the next Tranche mature? A date within two years moves R8 forward.
5. How often did you use the Critique prompt in the last three months? If rarely, drop R11.

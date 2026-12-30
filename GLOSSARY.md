# Finance Manager

A self-hosted, single-user app for tracking household income and expenses across several banks and currencies. It records and analyses; it does not budget.

## Language

### Money and accounts

**Bank**:
The institution holding one or more Accounts (BCGE, UBS, Cler, Crédit Agricole, Viseca). It may have a website, kept as its bare host name (`ubs.com`): its logo is that site's own icon, fetched from the site by the app and kept, never loaded from a third party; its monogram stands in when it has none or it can't be had.
_Avoid_: Provider, institution

**Account**:
A single ledger at a Bank, with one fixed Currency, an IBAN and a kind (current, savings, 3a, loan, credit card). Every Account tracked in the app is the household's own, whoever its holder is; money to or from an untracked account is income or expense.
_Avoid_: Wallet, pocket, own account

**Ledger**:
An Account's Transactions over one Period chosen by preset, oldest first, each with its whole signed amount and the balance after it, between the opening balance on top and the closing balance at the bottom, Transfer sides, Split and Unclassified Transactions included. When the Account opens within the Period, the Account's own opening balance stands at its opening date, before that day's Transactions. Its balance is the app's own, never re-anchored on a Statement balance: each Statement balance stands at its date, flagged where it disagrees, and each Gap at its days. It reads by month, each with its money in, money out and closing balance. Amounts are in the Account's Currency. It has its own Period, but no Comparison period and no filters. An Account with no Transactions has its Balance snapshots instead, each with the change since the one before. It leads its Account's page.
_Avoid_: Statement, account statement, register

**Currency**:
The ISO currency in which an Account holds its amounts (such as CHF, EUR or GBP).

**Base currency**:
The single currency, CHF, in which all amounts are reported and shown. It never changes.
_Avoid_: Reporting currency, home currency

**FX rate**:
The rate on a given date for converting one Currency into the Base currency. A Currency the ECB does not quote but that is pegged to one it does, such as AED to USD, takes its rate from that Currency's rate and the peg.
_Avoid_: Exchange rate, conversion rate

**Net worth**:
The sum, in the Base currency, of every Account's balance on a date, each converted at that date's FX rate, plus every Real Estate's and Life policy's value on that date. A loan's balance counts against it, and a Pension asset never counts in it. It moves with FX rates even when no money moves.
_Avoid_: Wealth, assets, total balance

**Net worth including pension**:
Net worth plus the value today of every Pension asset, before tax. It is always named in full, never "Net worth".
_Avoid_: Total wealth, gross net worth

**Liquid assets**:
On the Account balances Card, what the household can use: the sum in the Base currency of every shown Account's balance today except a loan's or a 3a's, each converted at today's FX rate, plus the value today of every Life policy not tied to 3a. A credit card Account counts.
_Avoid_: Cash, available money

**Locked**:
On the Account balances Card, what counts in Net worth but can only be withdrawn in the cases the law allows: the sum of every shown 3a Account's balance today and the value today of every Life policy tied to 3a. A Pension asset is not Locked; it stands outside Net worth.
_Avoid_: Blocked, frozen, illiquid assets

**Debt**:
On the Account balances Card, the sum in the Base currency of every shown loan Account's balance today, each converted at today's FX rate. Liquid assets, Locked, Real Estate and Debt make the Card's Net worth.
_Avoid_: Liabilities, loans total

**Gross assets**:
What the household holds today before what it owes on loans: Liquid assets, Locked and Real Estate together, in the Base currency. What a credit card Account owes is already taken off its Liquid assets; Pension assets are not in it.
_Avoid_: Total assets, wealth, net assets

**FX effect**:
The part of the change in Net worth over a stretch of time that comes from FX rates moving, not from money moving: each non-CHF Account's balance at the start, and each of its amounts in or out since, valued at the FX rate at the stretch's end instead of the rate on its own date; and what each cross-currency Transfer gained or lost against the FX rate on its date. An Account in the Base currency has none of the first. A loan's Balance snapshots, a Real Estate's Valuations and other changes that are not FX never count in it.
_Avoid_: Forex effect, currency gain, currency loss, exchange effect

**Valuation effect**:
The part of the change in Net worth over a stretch of time that comes from the values of Real Estate and Life policies moving: each one's value at the stretch's end less its value at its start. Pension assets never count in it.
_Avoid_: Revaluation, appreciation, property gain

### Pension and insurance

**Holder**:
The person a 3a Account, a Pension asset or a Life policy belongs to, by name. It is a label, not a login.
_Avoid_: Owner, user, member

**Pension asset**:
A pension fund or vested benefits balance of one Holder, valued by hand in the Base currency, before tax, from its certificate. It is not an Account. Its value on a date is the latest entered on or before that date, and nothing before the first; once closed, its last value is zero. It counts only in Net worth including pension.
_Avoid_: Second pillar, LPP, retirement account

**Life policy**:
A life insurance contract of one Holder, valued by hand in the Base currency at its surrender value, never its insured sum, and dated as a Pension asset is. It is either tied to 3a or can be surrendered freely. It counts in Net worth.
_Avoid_: Insurance, insured sum

**Pension page**:
The page of each Holder's 3a Accounts, Pension assets and Life policies, with their total per Holder and the date of each entered value, and Net worth including pension.
_Avoid_: Retirement page

### Borrowing

**Real Estate**:
A property the household owns, named by the user, valued in the Base currency. It is not an Account: it has no Bank, no Transactions and no Import. Its value on a date is its latest Valuation on or before that date, and nothing before its first one; once sold, its last Valuation is zero. The Account balances Card shows each Real Estate worth more than zero today, beside the Accounts. It is never written in the plural: "Real Estate" names the list too.
_Avoid_: Home, property, house, asset, Real Estates

**Valuation**:
What a Real Estate is worth on a date, entered by hand.
_Avoid_: Estimate, appraisal, value snapshot

**Equity**:
A Real Estate's value on a date less the Outstanding balance of the Mortgages secured on it.
_Avoid_: Net equity, own funds

**Loan-to-value**:
The Outstanding balance of the Mortgages secured on a Real Estate divided by its value on a date, as a percentage.
_Avoid_: LTV ratio, loan ratio, mortgage ratio

**Mortgage**:
A debt secured on one Real Estate, named by the user, made up of one or more Tranches, which may be at different Banks.
_Avoid_: Hypothek, home loan

**Tranche**:
One part of a Mortgage, held in a loan Account that may hold several Tranches, with its own amount borrowed, rate type, rate (the fixed rate, or for SARON the bank's margin), start date and Maturity date. Its balance is its amount borrowed less the Principal repayments naming it. A loan Account outside any Mortgage holds no Tranche.
_Avoid_: Loan part, slice, sub-loan

**Maturity date**:
The date a Tranche's term ends and it must be repaid or refinanced. A SARON Tranche may have none.
_Avoid_: Renewal date, expiry, end date

**Refinancing**:
Replacing a Tranche at its Maturity date by a new Tranche of the same Mortgage, which takes over what the old one still owes; the old one closes at zero. In the same loan Account no money moves; at another one, a Transfer repays the old Tranche.
_Avoid_: Renewal, rollover, extension

**Mortgage interest**:
The part of a Mortgage payment that is the cost of borrowing, for one named Tranche: an expense, never a reduction of the debt.
_Avoid_: Loan cost, financing cost

**Principal repayment**:
The part of a Mortgage payment that reduces a Tranche's balance: money into the Tranche's loan Account that names the Tranche, usually a Transfer, neither income nor expense.
_Avoid_: Amortisation payment, capital repayment, direct amortisation

**Pledged 3a**:
A 3a Account pledged as a whole to one Mortgage, its balance set aside to pay the debt down later.
_Avoid_: Collateral, linked 3a

**Indirect amortisation**:
Money moved into a Pledged 3a: it reduces the Mortgage's Net debt without moving any Tranche's balance. Growth inside the 3a is not counted as indirect amortisation.
_Avoid_: 3a payment, pillar contribution

**Outstanding balance**:
What a Mortgage owes on a date, as its Banks say: the sum of the balances of the loan Accounts holding its Tranches. What the Tranches' balances do not add up to is shown as not in any Tranche.
_Avoid_: Principal, loan amount, mortgage balance

**Net debt**:
A Mortgage's Outstanding balance less the balances of its Pledged 3a Accounts.
_Avoid_: Effective debt, real debt

**Debt reduction**:
Over a Period, the Principal repayments and the Indirect amortisation of a Mortgage, shown apart.
_Avoid_: Amortisation, paydown

**Effective rate**:
Over a Period, the Mortgage interest paid on a Tranche or a Mortgage divided by its average Outstanding balance, as a yearly rate.
_Avoid_: Real rate, actual rate, APR

**Rate stress test**:
What the Mortgage interest and the Profit would be if every Mortgage cost one Simulated rate, everything else unchanged. It is only tried, never recorded, and counts in no other figure.
_Avoid_: Simulation, scenario, affordability check

**Simulated rate**:
The yearly rate tried in a Rate stress test, all in: for a SARON Tranche, the bank's margin is part of it.
_Avoid_: Effective rate, stress rate, imputed rate

**Mortgage page**:
The page of one Mortgage: each Tranche with its balance, rate type, rate, Maturity date and time left, drawn from its start to its Maturity date on one time axis with today marked; what is not in any Tranche; the Outstanding balance, Net debt and the time left to the next Maturity date of an open Tranche; and over a Period its Mortgage interest against its Debt reduction and its Effective rate.
_Avoid_: Loan page, debt dashboard

**Mortgages page**:
The page of every Real Estate and Mortgage together, on today: their totals (the Real Estate's value, the Mortgages' Outstanding balance and Net debt, and the Loan-to-value of the Mortgages secured on Real Estate against that value) and their Equity; then each Real Estate drawn to one scale, the debt secured on it stacked by Tranche under its Equity. One opens in place into its own figures and the Mortgages secured on it, each with its Outstanding balance, Net debt, open Tranches and next Maturity date. Under them stands the Rate stress test.
_Avoid_: Mortgage list, debt overview, portfolio

### Transactions

**Transaction**:
One movement of money on one Account, dated and signed, in that Account's Currency.
_Avoid_: Entry, posting, operation, line

**Transaction detail**:
What is shown and done for one Transaction: it is classified, Split and linked as a Transfer, beside its bank fields and History. It shows in the Transaction drawer over the Transactions list, or on its own page; either way, opened from the Transactions list, it steps to the previous or next Transaction of that list.
_Avoid_: Transaction page, detail view

**Transactions list**:
The Transactions matching the current filters, newest first, paged.
_Avoid_: Filtered list, transactions page

**Recent transactions**:
The latest six Transactions, newest first, whatever the Period, each with its direction (received, paid, or a Transfer side), its Category, how long ago it was booked and its signed amount, money in set apart from money out and a Transfer side neither. It ends in the Transactions list.
_Avoid_: Financial activity, recent activity, activity feed

**Transaction drawer**:
The whole Transaction detail in a side drawer over the Transactions list, opened from a row of the list. It steps to the previous or next Transaction of that list, and its "Full page" opens the Transaction detail's page.
_Avoid_: Transaction preview, preview pane, side panel, modal

**Add button**:
The one button at the top right of a page that lists items, from which they are added; on a page that adds several kinds it offers a short menu of them.
_Avoid_: New button, create button, plus button

**Add drawer**:
The drawer at the right of the screen in which any item is created (a Bank, an Account, a Manual transaction, a Mortgage, a Tranche and every other), opened from the Add button at the top right of the page that lists it. It is the only place an item is created.
_Avoid_: Create modal, new panel, sheet, create form

**Edit drawer**:
The Add drawer's counterpart, in which an existing item is edited with the fields it was added with, opened from the item's Edit button.
_Avoid_: Edit modal, edit page, settings form

**Transfer**:
A pair of linked sides moving money between two of the user's own Accounts, possibly in different Currencies. Each side is either a whole Transaction or one Split line of a Transaction. It is neither income nor expense.
_Avoid_: Internal movement

**Transfer candidate**:
A suggested, not yet confirmed, pairing of two whole Transactions as a Transfer. Split lines are never suggested.

**Manual transaction**:
A Transaction entered by hand, for an Account with no usable bank export or for a period its export doesn't cover. It becomes an imported Transaction when an Import links a row to it, and a Manual transaction again if that Import is undone.

**Manual match**:
A Manual transaction that a row of a previewed Import may be: same Account and amount, dates at most 5 days apart. The user links them, adds the row as new or skips it.
_Avoid_: Duplicate, Transfer candidate

### Import

**Import**:
One upload of one bank file into one Account, previewed before it is committed.
_Avoid_: Sync, upload

**Import format**:
The one file format (CAMT.053, OFX, or a specific bank CSV layout) an Account is imported from.
The bank CSV layouts are UBS CSV, Viseca CSV and Cler CSV. Viseca CSV is a Viseca credit card bill, one row per card movement with purchases positive and refunds and bill payments negative (the sign is flipped on import), no IBAN, no balances, only `BOOKED` rows kept, and a statement period read from its file name (`…YYYY-MM-DD-to-YYYY-MM-DD.csv`), widened to cover every row, or else spanning its rows. Cler CSV is a Cler account export with a balance on every row, no IBAN and no bank reference, and a period running from its oldest row to the export date in its file name, or else to its newest row.
It can be set or changed only while none of the Account's Transactions has a Fingerprint.
_Avoid_: File type, parser

**Fingerprint**:
The identity of a Transaction from the bank's point of view, defined by its Account's Import format, used to recognise it when the same period is imported again.
_Avoid_: Hash, dedup key

**Statement balance**:
The balance an Account had at a date according to the Bank, used to check that the imported Transactions are complete.
_Avoid_: Bank balance

**Balance snapshot**:
A Statement balance entered by hand, for Accounts whose exports contain no balances.

**Completeness check**:
The standing check that every imported Account's data is current and has no Gaps, and that every Account with Transactions adds up to its latest Statement balance.
_Avoid_: Data health, import check, freshness

**Gap**:
A stretch of days between two of an Account's Imports that no Import's statement period covers and no Manual transaction fills. The quiet days before the Import that ended a Dormant state are no Gap when that Import opens on the balance the Account already had.
_Avoid_: Hole, missing period

**Stale**:
The state of an imported Account whose data ends too long ago, counted from the last day its latest Import covers; or of the FX rates, when the newest is too old or they haven't been fetched for too long.
_Avoid_: Outdated, old

**Dormant**:
The state the user gives an imported Account that is still open but on which no new movement is expected. Its last known balance stands as today's, so it is never Stale; it ends when the user says so or when an Import adds newer Transactions.
_Avoid_: Inactive, unused, excluded, archived

**Attention item**:
A condition in the current data that asks the user to act, one per kind and subject: the FX rates are Stale; an Account fails the Completeness check (Stale, never imported, with Gaps, or not adding up to its Statement balance); Transactions are Unclassified; a Recurring payment is Missed or has a Price increase; a Tranche reaches its Maturity date within six months, or has passed it with a balance left; a Mortgage names no Real Estate; a Pension asset's or Life policy's last value, unless zero, is more than 15 months old. It exists only while its condition holds and goes away by itself once fixed. It is never stored, and it links to where it is fixed.
_Avoid_: Notification, alert, event, warning

### Classification

**Category group**:
The top level of the two-level classification, typed as Income, Expense or Capital.

**Capital**:
The Category group type for large one-off movements of wealth, such as a property sale or a pension buy-in. These count as neither income nor expense but still affect cash flow and balances.
_Avoid_: Exceptional, one-off, investment

**Category**:
The second level of classification, belonging to exactly one Category group. Signed amounts net within it, so a refund reduces spending.
_Avoid_: Subcategory, class

**Category total**:
A Category's net signed amount in the Base currency over the Categories page's Period (by default Last 12 months), with its trend per Interval of that Period. It counts every Transaction and Split line classified under the Category, and no Transfer side; a refund reduces it. A Category group's total is the sum of its Categories' totals. The Categories page draws them in the group's own direction: money out up for Expense and Capital, money in up for Income.
_Avoid_: Category spend, budget, category balance

**Category flow**:
On the Categories page, the Period's classified money drawn from where it came from to where it went: money in by Income Category, money out by Expense or Capital group, each group unfolding into its Categories, every one as wide as its Category total. One whose net runs the other way (a group refunded more than it spent) stands on the other side. It ends in what is **Left over**, money in less money out, or in the **Shortfall** when more went out. Unlike Profit it counts Capital, and unlike Net cash flow it leaves out what is Unclassified; Transfers are in none of them.
_Avoid_: Sankey, savings, surplus

**Split**:
The division of one Transaction's amount into Split lines that sum exactly to it, so it can be classified under several Categories while staying one Transaction.
_Avoid_: Breakdown, allocation, child transaction

**Split line**:
One part of a Split: an amount in the Transaction's Currency, of either sign, with its own Tags and note, and either its own Category (of any Category group type) or a Transfer, never both. A line with a Category may also name its own Payee; one that doesn't takes its Transaction's Payee. A Transfer line has no Payee.
_Avoid_: Sub-transaction, part, share

**Payee**:
The clean, user-managed name of the counterparty of a Transaction, as opposed to the raw bank description. It may have a website, kept as its bare host name (`netflix.com`): its logo is that site's own icon, loaded as a Bank's is, and its monogram stands in when it has none. Merging a Payee into one without a website gives that one the merged Payee's website. The Payees page draws each one as large as its money out over the Period.
_Avoid_: Merchant, beneficiary, counterparty

**Payee total**:
A Payee's net signed amount in the Base currency over the Payees page's Period (by default Last 12 months), with its trend per Interval of that Period. It counts every Transaction and Split line the Payee is named on or inherited by, Unclassified ones included, and no Transfer side; a refund reduces it.
_Avoid_: Payee spend, payee balance, yearly total

**Tag**:
A free label cutting across Categories, many per Transaction, such as "Vacation 2024".
_Avoid_: Label, project

**Tag total**:
A Tag's net signed amount in the Base currency over the Tags page's Period (by default All time). It counts every Transaction and Split line carrying the Tag, a Split line carrying its Transaction's Tags as well as its own, Capital and Unclassified ones included, and no Transfer side; a refund reduces it. Its trend runs per Interval from the Tag's first to its last amount in the Period. Tag totals are never added together, as one Transaction may carry several Tags.
_Avoid_: Project cost, tag spend, tag balance

**Unclassified**:
The state of a Transaction that has neither a Category nor a Transfer, or that has a Split line with neither. A Transaction awaiting confirmation as a Transfer is still Unclassified. Unclassified money is in or out by the sign of each such amount, a Split line's own, not its Transaction's.
_Avoid_: Uncategorised, inbox

**Bulk edit**:
One manual edit applied to many selected Transactions at once: setting a Category or a Payee, or adding or removing a Tag. Tags already on a Transaction are never replaced. A Split or Transfer Transaction is left out of a Category change, and the edit says how many were left out.
_Avoid_: Mass edit, batch edit

**Rule**:
An ordered condition-to-action pair that classifies Transactions. For each field, the first matching Rule wins; a manual edit always beats any Rule.
_Avoid_: Filter, automation

**Recurring payment**:
One Payee's series of expenses of a similar amount at a regular cadence, recognised from Transactions and Split lines already recorded. A Payee may have several; a price change continues the same series. It is never scheduled or entered in advance. One the user has dismissed stays out of view until restored.
_Avoid_: Subscription, standing order, regular charge

**Charge**:
One payment a Recurring payment is recognised from: an unsplit Transaction, or a Split line, classified under an Expense Category with a Payee, and money out. A refund is not a Charge.
_Avoid_: Payment, debit, occurrence

**Missed**:
The state of a Recurring payment whose next expected date, plus a grace of a quarter of its cadence, has passed without a Charge, while its Account's data reaches beyond the grace's last day.

**Not yet imported**:
The state of a Recurring payment that would be Missed, but whose Account's data doesn't reach beyond the grace: the Account is Stale, its data ends sooner, or a Gap falls after the last Charge. It still counts in the yearly cost.
_Avoid_: Pending, unknown

**Ended**:
The state of a Recurring payment with no Charge for two full cadences. A later matching Charge makes it active again.

**Price increase**:
The flag of a Recurring payment whose last Charge is higher than the one before. It shows until the next Charge.

**New**:
The flag of a Recurring payment whose first Charge is within the last 90 days. An Ended one charged again is not New.

**Dismissal**:
The user's record that a Recurring payment is a false positive, anchored on its Charges: any series containing one of them stays out of the list and the total until the Dismissal is restored.
_Avoid_: Hide, ignore, exclusion

### History

**History entry**:
An append-only record of one change to domain data: what changed, from what to what, when, and by which actor (manual edit, Rule, Import, system).
_Avoid_: Log, event

**Batch**:
The group of History entries produced by one user action, such as a bulk edit, a Payee merge or an "apply to existing".

### Tax

**Tax year**:
One whole calendar year, by booking date, over which the Tax file is read. It is not a Period: it ends on 31 December, not today. The current one can be read before it ends and is marked "to date".
_Avoid_: Fiscal year, Period, tax period

**Tax group**:
A heading of the Tax file, named by the user, that gathers the Categories marked with it. A Category carries at most one, and neither a Tag nor a Payee carries any, so no amount counts twice. It says where an amount is listed, never whether it is deductible.
_Avoid_: Deduction, tax category, tax tag

**Tax file**:
The household's private worksheet for one Tax year: what its tax return asks for, each total traceable to its Transactions. It is always worked out from the current data, never stored; it calculates no tax and replaces no bank certificate.
_Avoid_: Tax return, tax report, tax statement

**Tax FX rate**:
The tax authority's rate for one Currency and one Tax year, entered by hand: an average for everything that moved in the year, and one for 31 December for balances and debts. Until it is entered, the Tax file uses the FX rate and says so.
_Avoid_: Tax rate, official rate

**3a contribution**:
A Transfer from an Account that is not a 3a into a 3a Account, counted for that Account's Holder. Interest credited to a 3a and moves between 3a Accounts are none. Unlike Indirect amortisation, the 3a need not be pledged.
_Avoid_: 3a payment, pillar contribution, deduction

### Reporting

**Drill-down**:
The list of Transactions behind one reported number, filtered exactly as that number was, from which the number can be worked out: their sum, their count, or their sum over the periods averaged. A number derived from several others opens the Transactions behind all of them. Balances are checked on their Account, not by a Drill-down.
_Avoid_: Breakdown, detail view, cell Transactions

**Card**:
One section of Analytics: its mark (a strip of Banks, a ring, a heatmap, two overlapping areas, stacked bars, or a line), each figure linking to its Drill-down, or for balances to their Accounts, with any facts its mark doesn't state under it. The figures of the EUR FX rate Card link nowhere: no Transaction stands behind a rate. A Card that shows income and expense day by day is read as a flow: two overlapping areas, income and expense, drawn as running totals from its first day, whose gap is its Profit, so its last gap is the Profit of the whole stretch.
_Avoid_: Chapter, tile

**Analytics**:
The landing page: a single fixed page of reports, read over one Period at a time, which some Cards may replace with their own Card Period: the Key figures (Net worth today; Net cash flow over the Period) and the Profit and loss, the page's spine, which stand on their own; then the spending insight, Recent transactions, Account balances today, income by Category and spending by Category over the whole Period, each as a ring of its parts, the Unclassified money going its way always its last part, set apart from the Categories and counted in every share, Income vs. expense day by day, the Capital movements, Income, Expense, Profit and Net cash flow per Interval of the Period with Profit's best, weakest and average complete Interval, and the EUR FX rate day by day, each drawn as a Card. What stands today whatever the Period, Recent transactions and Account balances, stands beside the statement; the Cards read over the Period stand under it, across the page, under one heading: Over the Period (income by Category, spending by Category, Income vs. expense, Capital movements, Profit per interval, EUR FX rate). Each figure opens its Drill-down, and each balance opens its Account.
_Avoid_: Analysis page, reports page, dashboard, widget

**Critique prompt**:
Text built from Analytics as read, its Period and each Card's Card Period, and from Financial health over the same Period, for the reader to copy and paste into an AI assistant of their choice, asking it to critique the household's finances. It carries figures only, never a Transaction, Payee, Bank or Holder, and the app never sends it anywhere itself.
_Avoid_: Export, share, AI prompt, report

**Financial health**:
The page, beside Analytics, that says what the household's figures mean: its Financial indicators in six dimensions (Profitability, Liquidity and resilience, Income stability, Spending structure, Debt and financing, Wealth accumulation) and the Financial insights they give rise to. It is read over one Period, with no Card Period, and gives no overall score.
_Avoid_: Health score, financial check-up, data health

**Financial indicator**:
One figure of Financial health, read over the Period, today, or a stretch of its own that never follows the Period, which it always names. It is worked out from the current data, never stored, and carries its Data confidence.
_Avoid_: KPI, metric, ratio, score

**Data confidence**:
How far one Financial indicator can be relied on, given the data it depends on: Complete, Partial (it can be worked out, but some of that data is Stale, old, missing or Unclassified) or Unavailable (it can't, which is never the same as zero). It always says why, and is never summed up for the whole page.
_Avoid_: Data quality score, reliability, data health

**Financial insight**:
What a fixed rule finds in the Financial indicators, assessed as positive, neutral or to watch, with the figures and the condition behind it. It interprets and never advises. Unlike an Attention item it asks for nothing to be fixed; the spending insight is not one. It is always named in full.
_Avoid_: Insight, recommendation, advice, alert

**Profit rate**:
Profit as a percentage of Income over a stretch of time; there is none when Income is zero or negative. Its change is in percentage points.
_Avoid_: Savings rate, margin, profit margin

**Liquid asset coverage**:
How many months of Expense today's Liquid assets come to, at the average of the last 12 complete calendar months (or of the 6 to 11 there are), whatever the Period. It does not say the money is available at once.
_Avoid_: Emergency fund, runway, cash reserve

**Interest sensitivity**:
What one more percentage point on every Mortgage's rate would cost a year, on today's Outstanding balance and as if all of it were repriced at once. It is not an affordability check.
_Avoid_: Interest rate risk, stress cost

**Rate headroom**:
By how many percentage points the rate of every Mortgage could rise before the added Mortgage interest used up the Profit of the last 12 months, everything else unchanged. It is not an affordability check.
_Avoid_: Affordability, safety margin, annualised Profit

**Categories per interval**:
A page of its own, beside Analytics, read over one Period chosen by preset: every Category group with something booked in the Period, its Categories under it, then, last and set apart, what is still Unclassified, money in and money out each on its own row; each per Interval, with its Total and its average over the complete Intervals. Its Intervals follow the Period's length unless the reader chooses month, quarter or year, any that splits the Period into two or more. Each figure opens its Drill-down.
_Avoid_: Category breakdown, category report

**Period**:
The stretch of days Analytics, Financial health, Categories per interval, the Categories page, the Payees page, the Tags page, a Ledger, or one of Analytics' Cards, is read over: from a start date, never before the first Transaction (for a Ledger, its Account's first Transaction or Balance snapshot), to today. It is split into months, quarters or years by its length, except on the Income vs. expense Card, which is always split into days, in a Ledger, always into months, and in a Tag total's trend, by the length of the stretch it runs over; its first Interval starts at the start date and its last is shown "to date", both set apart from complete ones. The spending insight always speaks of the last complete month, whatever the Period.
_Avoid_: Span, date range, period window, period view, lookback

**Interval**:
One day, month, quarter or year a Period is split into, the same for the whole Card. Only its first and last may be partial; averages use complete ones only.
_Avoid_: Period, bucket, step

**Period preset**:
A named way of choosing a Period's start date: "Year to date", "Last 12 months", "Last 24 months", "Last 36 months", "Since <year>" for this calendar year to date and up to four whole ones before it ("Since 2025"), or "All time", which starts at the first Transaction. A "Since" preset's name moves on each New Year with its start; its slug in the URL (`this-year-and-last-1`) never changes. A Period chosen by preset moves with it as days pass. Presets are the only way to choose a Period: a start date is no longer typed in (ADR-0021).
_Avoid_: Span preset, quick range, shortcut

**Card Period**:
The Period preset one Card of Analytics is pinned to, in place of the page's Period, until set back to the page's. The Card is then read wholly over it: its Intervals, its Drill-downs and its Comparison period. The Key figures, the spending insight, Recent transactions and the Account balances have none.
_Avoid_: Card Span, override, local period

**Spent**:
On Analytics, a stretch's Expense, net of its refunds, plus the money out still Unclassified: the total of Spending by Category and of each month of the spending insight. Unclassified money in is no spending and never nets against it. The Profit and loss's Expense leaves Unclassified out.
_Avoid_: Spending total, outflow

**Received**:
On Analytics, a stretch's Income plus the money in still Unclassified: the total of Income by Category. Unclassified money out never nets against it, and neither Capital nor an expense's refund counts. The Profit and loss's Income leaves Unclassified out.
_Avoid_: Income total, earned, inflow

**Capital movements**:
The Card of Analytics that shows what the Capital of its Period is made of and when it moved: money out by Capital Category first, then money in, then the net of the two, which is the Profit and loss's Capital over the same Period. Each amount counts as out or in by its own sign, a Split line's own: unlike a Category total, a sale and a purchase in one Category never net, and a refund is money in. It counts no Transfer, so neither a Principal repayment nor a 3a contribution made as one is in it, and nothing still Unclassified.
_Avoid_: Capital outflow, capital flow, investments

**EUR FX rate Card**:
The Card of Analytics that draws the FX rate of EUR, in CHF per one EUR, on each day the rate was published over its Period, and states the rate in effect on the Period's first day (or, when none is, the first rate published in the Period, with its date), the newest rate on or before today with its date, and the change between the two as a percentage, neither good nor bad. With no rate in effect anywhere in the Period it draws nothing and says so. It explains part of the FX effect; it does not state the FX effect.
_Avoid_: Exchange rate chart, currency chart, forex card

**Profit**:
Income minus expense over a stretch of time, with Capital left out. It is negative when more went out than came in.
_Avoid_: Kept, net profit, savings, net, surplus

**Net cash flow**:
All the money that moved in and out over a stretch of time, Transfers left out: Profit plus Capital plus what is still Unclassified. It is negative when more went out than came in.
_Avoid_: Net incl. Capital, net profit, net result, bottom line

**Profit and loss**:
The statement of a Period on Analytics: its Income, Expense, Profit, Capital, Unclassified (when there is any) and Net cash flow, then the FX effect (when any Account outside the Base currency holds money or moves it in the Period or its Comparison period), the Valuation effect (when any Real Estate or Life policy has a value in the Period or its Comparison period), Other balance changes (when there are any in the Period or its Comparison period) and the change in Net worth over the Period, which they add up to from Net cash flow; each beside its value over the Comparison period and the change. Capital, Unclassified, the FX effect, the Valuation effect and Other balance changes are neither good nor bad. The FX effect, Other balance changes and the change in Net worth open the Accounts, and the Valuation effect its Real Estate or the Pension page (the Accounts when both have a value, with what each did under it, opening its own page), not a Drill-down.
_Avoid_: P&L, income statement, statement, summary

**Other balance changes**:
The part of the change in Net worth over a stretch of time that is none of Net cash flow, the FX effect and the Valuation effect: an Account's opening balance when it opens within the stretch, a change in a loan's Balance snapshots, an Account left out for want of an FX rate. A cross-currency Transfer whose sides fall on different days counts what it gained or lost against the FX rate on the later side's date; until then, the money in transit is an Other balance change.
_Avoid_: Remainder, unexplained, adjustments

**Comparison period**:
The stretch a Period's figures are compared with. For a Period to date of a calendar quarter, year, or years, it is the same stretch of the previous one, a short month compared up to its last day; for any other Period, the stretch of the same number of days just before it. Flows are compared with it only when the Transactions cover at least nine tenths of it; otherwise the figure says it is not compared, and why.
_Avoid_: Comparison span, baseline, previous period, last period

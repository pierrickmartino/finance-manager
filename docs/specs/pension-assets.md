# Spec: Pension assets, Life policies and Locked wealth

Status: agreed, not built. Issue #490 is the full spec to build from; where the two differ, the issue wins. `GLOSSARY.md` already uses the target vocabulary, so until each step ships it runs ahead of the app. The binding decision is ADR-0048.

## Problem Statement

My pension fund balance appears nowhere in the app, although it is a large part of what my household has saved. Meanwhile my 3a Accounts count as Liquid assets, although I can't use that money freely. So I can't answer either "what do we have?" or "what could we use?". My partner's pension and mine are separate, and I want to see each.

## Solution

I record each Pension asset and Life policy by hand from its yearly certificate. The app sorts wealth by what we can do with it:

| Item | Counts in Net worth | Shown under |
| --- | --- | --- |
| Current, savings and credit card Accounts | Yes | Liquid assets |
| Life policy that can be surrendered freely (3b) | Yes, at surrender value | Liquid assets |
| 3a Account, and Life policy tied to 3a | Yes | Locked |
| Real Estate and Debt | Yes, as today | As today |
| Pension fund and vested benefits | No | Net worth including pension only |
| AHV/AVS | Not recorded | Nowhere |

- Net worth = Liquid assets + Locked + Real Estate − Debt.
- Net worth including pension = Net worth + Pension assets.

## User Stories

### Step 1: Locked

1. As the user, I want 3a balances under a Locked subtotal instead of Liquid assets, so that Liquid assets are what we can use.
2. As the user, I want Net worth to be unchanged by this, so that my history stays comparable.

### Step 2: Holders and Pension assets

3. As the user, I want a short list of Holders, by name, so that I can say whose pension is whose.
4. As the user, I want to rename a Holder, but be refused when deleting one in use, so that no asset loses its Holder by accident.
5. As the user, I want to set a Holder on a 3a Account, optionally, so that my existing Accounts keep working until I do.
6. As the user, I want to add a Pension asset with a name, a Holder and a type (pension fund or vested benefits), so that it is recorded once.
7. As the user, I want to enter its value on a date, in CHF before tax, and correct or delete a value, so that it matches my certificates.
8. As the user, I want the last value to hold until the next, with its date shown, so that I know how old the figure is.
9. As the user, I want to close a Pension asset with a final value of zero, so that a job change or withdrawal keeps its history.
10. As the user, I want one Pension page listing each Holder's 3a Accounts and Pension assets with totals per Holder, so that I see each person's position.
11. As the user, I want 3a Accounts without a Holder listed under "No holder", so that none is hidden.
12. As the user, I want Net worth including pension on the Account balances Card and the Pension page, so that I see the whole without it crowding my monthly review.
13. As the user, I want one line under the Accounts page's total stating Net worth including pension and opening the Pension page, so that I find the pension money from there.

### Step 3: Life policies, reminders and the Critique prompt

14. As the user, I want to add a Life policy with a name, a Holder and whether it is tied to 3a, so that it counts as Liquid assets or Locked.
15. As the user, I want to enter its surrender value by date, so that the insured sum never counts as wealth.
16. As the user, I want changes in Life policy values inside the Valuation effect, with the figures behind it told apart from Real Estate, so that the Profit and loss still adds up.
17. As the user, I want an Attention item when a Pension asset's or Life policy's value is more than 15 months old, so that I enter the new certificate.
18. As the user, I want no Attention item once the last value is zero, so that closed assets stay quiet.
19. As the user, I want the Critique prompt to state the household's Locked and Pension asset totals, without names or per-Holder figures, so that the critique sees all our savings.

## Implementation Decisions

- **Values** follow Valuations: one per asset and date, integer CHF minor units, never negative; the value on a date is the latest on or before it, and nothing before the first.
- **Subtotals** are worked out from Account kind and the Life policy's 3a flag. Locked is never stored, so step 1 needs no migration.
- **Every page stating Net worth** (Analytics, Accounts) must keep agreeing on it. Life policies therefore enter Net worth in the one place it is computed, not on each page.
- **The Accounts page** total stays Net worth. Life policies are listed as Real Estate is; Pension assets are not listed there; the line under the total opens the Pension page instead.
- **Valuation effect** is measured, never taken as a remainder (ADR-0041).
- **Holder** is a label. It grants no access and filters nothing outside the Pension page.
- **Attention items** are derived on read (ADR-0019): a value is old when its date is more than 15 calendar months before today.
- **Creation** happens in the Add drawer (ADR-0046). Every change writes History entries.
- **Buy-ins, EPL repayments and premiums** are classified as they are today. A premium that states its savings part can be Split: cost as Expense, savings as Capital.

## Testing Decisions

- Step 1: a 3a balance moves from Liquid assets to Locked, and Net worth is equal before and after.
- A Pension asset changes Net worth including pension and leaves Net worth, its history and the Profit and loss untouched.
- A Life policy value change appears in the Valuation effect, and the Profit and loss still sums to the change in Net worth, including across the policy's first value and its closing zero.
- Dates: before the first value, on it, between two, and after a closing zero. For age, exactly 15 months and one day more.
- The Critique prompt contains no Holder, Pension asset or Life policy name.
- A Holder in use can't be deleted.

## Out of Scope

- *Assurance-vie* and any value outside CHF.
- Withdrawal tax, projected pensions, conversion rates and buy-in potential.
- 3a contribution room.
- Pledging a Life policy tied to 3a. The household has none; if it gets one, its surrender value should reduce Net debt, or Net debt reads too high.
- Pledging a Pension asset. Such a pledge is extra security, not money set aside to repay, so it must not reduce Net debt.
- Holders on other Accounts or Real Estate, and any second login.
- Importing certificates.
- Net worth including pension over time, or as a Key figure.

## Further Notes

- **Separate change, agreed alongside this one:** an Attention item when a Real Estate's last Valuation, unless zero, is more than 24 months old. An old Valuation distorts Net worth and Loan-to-value. A new Valuation clears it, even at the same amount. The threshold is longer than 15 months because no yearly certificate arrives for a property. The Glossary's Attention item gains it when it is built.

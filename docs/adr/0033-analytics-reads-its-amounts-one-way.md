---
status: accepted (its "vs 30 Nov" superseded by ADR-0056: a full date is written as Settings asks)
---

# Analytics reads its amounts one way: signs, precision and dates

The Analytics critique found the page writing the same kind of figure several ways. Expense was CHF 52'078 in the Profit and loss and CHF -52'136 in Spending by Category, and the two never visibly reconciled. The Profit per interval table showed cents in its totals (CHF 94'369.67) beside whole francs everywhere else. Minus signs came as "CHF -58", "−CHF 2'305" and "−1.3k". Recent transactions mixed "5 days ago" with "27.11.2026". Net worth's change gave no hint of what it was compared with, under a caption reading "Today".

- **Amounts keep the formatter's convention, "CHF -58", everywhere in the app.** A change keeps its explicit sign before the currency ("+CHF 500", "−CHF 2'305"), because a change always shows its direction; that is the one other form. (Superseded by ADR-0044 and ADR-0047: a change is written "CHF +500", "CHF -2'305".) The heatmap's compact cells take the formatter's hyphen-minus ("-2.2k"), so a cell and its row's Total sign alike.
- **Spending reads positive wherever a figure is only spending**: the Profit and loss's Expense, and now Spending by Category, whose hole is named "Spent". A table mixing money in and out (Profit per interval) stays signed as booked.
- **A total that counts something another figure leaves out says so**: Spending by Category's line "Includes CHF 58 still Unclassified." makes Spent = Expense + Unclassified readable on the page.
- **Whole francs on the page, cents in tooltips and accessible names**: the heatmap's Totals and Averages now show whole francs, as every other Analytics figure does.
- **Dates follow Settings**: Recent transactions say "Today" and "Yesterday", then the date in the format chosen in Settings, never "5 days ago".
- **Net worth's change line names its date** ("vs 30 Nov"): its caption says "Today", and without the date the change reads as today's.
- **Words that depend on the data are not swapped in under the reader**: the spending insight's placeholder draws its title as a quiet bar rather than "Spending insights", which its headline ("Spending is easing.") then replaced. Its chart says which months it draws ("Spent per month, last 12 complete months"), whatever the Period, and its sentence names the stretch it kept a share over ("Over these 12 months you kept 45% of what came in.").
- **A quiet control still explains itself to the keyboard**: the Card Period's calendar icon shows its hint as a plate while it has keyboard focus. The icon itself stays as it is (the quiet pickers of the earlier Card groups work).

## Considered Options

- **A true minus before the currency for every amount in the app ("−CHF 58").** Rejected for now: the formatter's convention is the app's, follows the Swiss bank statements it is read beside, and is checked across every page; changing it is an app-wide decision, not Analytics'.
- **Show "Same as page" as text beside every following Card's calendar icon.** Rejected: the Cards' Period pickers were quieted on purpose; the keyboard plate gives the explanation without the noise.
- **Relative dates for the past week ("5 days ago").** Rejected: in a list that also shows dates in the format of Settings, two systems read as inconsistency.

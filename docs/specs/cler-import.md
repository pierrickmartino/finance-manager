# Cler import

Recommendation R1 of `docs/research/competitive-analysis-2026-12.md`. Decisions: ADR-0003 (amended) and ADR-0049.

## Problem Statement

I type every Cler movement by hand, because v1 assumed Cler had no export. Cler e-banking does offer a CSV. I can't use it: the app doesn't read its layout, and my Cler Account can't gain an Import format because it already has Transactions. Importing it naively would also count again what I already typed.

## Solution

Add a **Cler CSV** Import format. Let an Account gain or change its Import format while none of its Transactions has a Fingerprint. In the preview, let me link a row to the Manual transaction I typed for it, so that my classification stays and the Transaction becomes imported.

## User Stories

1. As the user, I want to import a Cler CSV into my Cler Account, so that I stop typing its movements.
2. As the user, I want to set or change an Account's Import format while none of its Transactions has a Fingerprint, so that an Account I kept by hand can start importing and a wrong choice can be corrected.
3. As the user, I want the Currency to stay locked once an Account has Transactions, so that amounts never change meaning.
4. As the user, I want each row that may be a Manual transaction shown with its Manual matches, nearest date first, so that I recognise what I typed.
5. As the user, I want to choose Link, Add as new or Skip for each of these rows, so that nothing is linked, doubled or dropped without my say.
6. As the user, I want one button that links every match with the same date, so that a long first Import stays quick.
7. As the user, I want a linked Transaction to keep its Payee, Category, Tags, Splits and Transfer, so that my work isn't lost.
8. As the user, I want Rules to fill only what is empty on a linked Transaction, so that they never overwrite my choices.
9. As the user, I want to undo an Import and get my linked Transactions back as Manual transactions, with the date and description I typed, so that undoing never deletes what I entered.
10. As the user, I want to import the full Cler history each time and have known rows recognised as duplicates, so that I don't have to choose a period.
11. As the user, I want the preview to reconcile the file against the Account with the links I chose, so that I see at once if something is missing or doubled.

## Implementation Decisions

### The Cler CSV layout

- The file is Windows-1252, with LF line endings, `;` separators and no metadata block. The newest row comes first.
- The columns are `Date de comptabilisation`, `Type d'ordre`, `Libellé`, `Montant débité (CHF)`, `Montant crédité (CHF)` and `Solde (CHF)`. The Currency is read from the amount headers.
- Dates are `DD.MM.YYYY`. Amounts have a decimal point and no thousands separator. Each row has either a debit or a credit, both unsigned.
- `Libellé` may be quoted, span several lines and hold doubled quotes (`""`). The table therefore can't be split into lines before it is split into fields.
- The file has no IBAN, bank reference, value date or statement period.
- **Balances:** `Solde` is the running balance. The closing balance is the newest row's. The opening balance is the oldest row's `Solde` less its amount.
- **Period:** from the oldest row to the export date in the file name (`YYYYMMDD_HHMM_…`), widened to cover every row. A renamed file ends at its newest row.

### Descriptions and Fingerprints

- Cler breaks text every 65 characters, even inside a word. A line of exactly 65 characters is joined to the next with nothing between them. Other line breaks become one space.
- The description is the order type, ` · `, then the joined text.
- For `Crédit` and `Paiement en Suisse via conseiller`, the first line of `Libellé` is also the counterparty name. Other order types have none.
- Every Fingerprint is a hash (ADR-0003) and includes the description. Changing how descriptions are built would stop the app recognising rows already imported.

### Manual matches

- A Manual match has the row's Account and exact amount, and a date within 5 days of it. It applies to every Import format.
- A Manual transaction can be linked to only one row.
- The Import can't be committed while a row with a Manual match has no choice. Skipping by default could drop a movement, and adding by default could double one.
- Near-duplicates against imported Transactions keep today's keep or skip choice.
- Linking gives the Transaction the row's bank fields, its Fingerprint and the Import, and it stops being Manual. History records the change.
- The preview keeps the Import format that read its file. Once the Account's format is another one, or none, the preview is neither shown nor committed: the file must be uploaded again.
- Commit rebuilds the preview, as today. It refuses a link whose Manual transaction has since changed so that it no longer matches, or is gone.
- Linking is refused for a row dated before the Account's opening date: the opening balance already includes that movement, so it would count twice. The way out is to choose Skip for the row, or to set an earlier opening date with the balance of that day, and link it then.
- A linked row gets no Transfer candidates. The Transaction keeps the Transfer it has, and one without a Transfer can be linked as one after the Import.
- On a linked Transaction, Rules add Tags only when it has none. They never extend a set of Tags the user chose.
- Reconciliation counts a linked Transaction once, on the bank's date.

### Undo

- Undo deletes the Transactions the Import added, and turns the linked ones back into Manual transactions with the date and description that were typed. Classification stays as it is at that moment.
- Undo is refused while the typed date of a linked Transaction is before the Account's opening date, which can happen when the opening date moved after the link. The Manual transaction would come back before an opening balance that already includes it, and count twice. The way out is to set the opening date back to the typed date or earlier, with the balance of that day, and undo again.
- The typed values must be stored with the link or read from History.
- The database trigger `transaction_bank_fields_immutable` refuses this change today, so a migration must allow it for undo only.

### Migration

- `account_import_format_check` gains `cler_csv`.

## Testing Decisions

- Tests check what the app returns and shows, never how the parser or the queries are built.
- **Main seam: the service functions, against the test database.** Tests preview, commit and undo an Import and update an Account. The Viseca import and safety-valve tests are the prior art. The parser gets no tests of its own: layout cases go through the preview.
- **One Playwright test** covers the journey: an Account with Manual transactions gains the Cler CSV format, imports with links, and imports the same file again with nothing new. The import undo test is the prior art.
- Fixtures are invented, like the existing ones, and copy the real layout: 65-character breaks inside words, multi-line quoted text, doubled quotes, French and German order types, a negative balance and several rows on one day. A real export is never committed: it holds names, addresses and loan numbers.
- **Layout:** every point of the layout above, a renamed file, and a damaged or foreign file being refused.
- **Import format:** it can change with no Transactions, with Manual ones only, and after every Import is undone; it can't change once a Fingerprint exists.
- **Manual matches:** link, add and skip; a commit with a missing choice being refused; dates 5 and 6 days apart; two rows competing for one Manual transaction; a link in another Import format; classification kept and Rules filling only what is empty.
- **Repeat imports:** the same file and an overlapping one; reconciliation after linking.
- **Undo:** linked Transactions return with their typed values and current classification; added ones are deleted.

## Out of Scope

- Recognising loan numbers in the text, proposing Tranches for interest, or pairing loan drawdowns with loan Accounts. Rules, Transfer candidates and the Tranche fields cover these by hand.
- Cler camt.053, and pasting rows from a web page.
- A check that a file belongs to the Account. The file has no IBAN, and only one Account uses this format. Revisit this if a second Cler Account opens.

## Further Notes

- The sample examined on 22 December 2026 starts from CHF 0.00 and its running balance has no breaks.
- Before the first Import, the Cler Account's opening balance must be CHF 0.00, dated no later than the oldest row of the full export. Otherwise the older rows are counted on top of an opening balance that already includes them.
- Export the full history each time. An export whose chosen range ends in the past would claim to cover days it doesn't, because its period ends on the export date.
- Loan drawdowns and repayments are large. Until they are linked as Transfers or classified, they can distort income and expenses.

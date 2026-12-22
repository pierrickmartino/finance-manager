# Import fixtures (synthetic)

Every file here is **hand-written and made up**: names, addresses, IBANs, references and payment text are invented. They stand in for the real anonymised exports of ticket #7, which the user may add later next to these files.

The files copy each bank's real format as closely as we know it. All balances reconcile to the cent, except the two files whose names say they are broken (`-missing-row`, `-tampered`).

Check the arithmetic with `node test/fixtures/import/check-fixtures.mjs`. It has no dependencies, and it fails if a file stops matching the values below.

Amounts below are signed (debit negative) and given in major units. Store them as integer minor units, so `-87.45` is `-8745`.

## Accounts

All IBANs have valid checksums. They share one owner, "Alex Muster", so Transfers can be linked across files.

| Account | Bank / Import format | IBAN | Currency | Files |
|---|---|---|---|---|
| UBS CHF | UBS / UBS CSV | `CH6900235235123456010` (`CH69 0023 5235 1234 5601 0`) | CHF | `ubs/*.csv` |
| BCGE CHF | BCGE / CAMT.053 | `CH3400788000050012345` | CHF | `bcge/bcge-chf-*.xml` |
| BCGE EUR | BCGE / CAMT.053 | `CH3100788000050012399` | EUR | `bcge/bcge-eur-*.xml` |
| Crédit Agricole EUR | Crédit Agricole / OFX | `FR7618206004006123456789050` (not in the file) | EUR | `credit-agricole/*.ofx` |
| Viseca card CHF (kind credit card) | Viseca / Viseca CSV | none | CHF | `viseca/*.csv` |
| Cler CHF | Cler / Cler CSV | none | CHF | `cler/*.csv` |

The OFX file has no IBAN. It identifies the account by `BANKID 18206`, `BRANCHID 00400` and `ACCTID 61234567890`, which are the bank, branch and account parts of the FR IBAN (RIB key `50`).

## Cases to file map

| Case | Where |
|---|---|
| Bundled entry (one Transaction, 3 details) | `bcge-chf-2025-10.xml`, `BCGE20251002000117` |
| Entries without `AcctSvcrRef` (fallback Fingerprint) | `bcge-chf-2025-10.xml` (3), `bcge-chf-2025-11.xml` (1), `bcge-eur-2025-10.xml` (1) |
| Identical same-day entries, no reference (occurrence index 0 and 1) | `bcge-chf-2025-10.xml`, two `-100.00` on 2025-10-05 |
| Non-BOOK entry (skipped) | `bcge-chf-2025-10.xml`, `PDNG` with `BCGE20251031000950` |
| Statement boundary | `bcge-chf-2025-10.xml` CLBD = `bcge-chf-2025-11.xml` OPBD = 16908.15. The Oct PDNG entry is booked in Nov under a new reference. |
| Tampered CAMT (reconciliation fails) | `bcge-chf-2025-10-tampered.xml` |
| Refund | UBS `9930290TI0000108` (+89.90, refunds `…104`). Crédit Agricole `2510140000004` (+129.99, refunds `2510100000003`). |
| Overlapping second export (dedup) | `ubs-chf-2025-10-16_2025-11-15-overlap.csv`, `ca-eur-2025-10-15_2025-11-14-overlap.ofx` |
| Removed row (reconciliation and running-balance gap) | `ubs-chf-2025-10-missing-row.csv` |
| Same-day, same-amount entries with different references | UBS `…110` / `…111` (two -4.50 on 2025-10-24) |
| Booking date ≠ transaction or value date | UBS `…102`, `…104`, `…109`, `…112`, `…115`, `…116`. BCGE `…000777`, Nov fees. |
| Cross-currency Transfer CHF → EUR | UBS `…106` -1000.00 CHF (2025-10-14) ↔ BCGE EUR `BCGE20251015000613` +1072.50 EUR (2025-10-15) |
| Same-currency CHF Transfer | BCGE CHF `BCGE20251010000342` -2000.00 ↔ UBS `…105` +2000.00 (both 2025-10-10) |
| Same-currency EUR Transfer (OFX side has no IBAN) | BCGE EUR `BCGE20251020000255` -500.00 (2025-10-20) ↔ CA `2510220000005` +500.00 (2025-10-22) |
| OFX closing balance only, derived opening | `ca-eur-2025-10.ofx` |
| OFX with closing tags (tolerant parser) | `ca-eur-2025-10-closed-tags.ofx` |
| Windows-1252 accents and `€` (byte `0x80`) | every `.ofx` file |
| Viseca backdated refund (`ValutaDate` before `Date`) | `TRX2025111000000100005` (+149.90, `Date` 2025-11-07, `ValutaDate` 2025-10-24) |
| Viseca bill payment, no `CardId` or `MerchantName` | `TRX2025102900000100002` (+1250.00), `TRX2025112900000100010` (+896.55) |
| Viseca foreign purchase | `TRX2025110300000100003` (12.50 USD), `TRX2025120500000100011` (49.90 EUR) |
| Viseca same-currency `OriginalAmount` ≠ `Amount` | `TRX2025111500000100006` (Amount 64.300, OriginalAmount 62.950 CHF) |
| Viseca row not `BOOKED` | `TRX2025112300000100007` (`PENDING` in the first bill, `BOOKED` in the second) |
| Viseca empty `Details` (falls back to `MerchantName`) | `TRX2025112100000100008` |
| Overlapping second Viseca bill (dedup) | `Bill-2025-11-10-to-2025-12-09.csv` |
| Viseca period from the file name, BOM | `Last_Bill-2025-10-24-to-2025-11-23.csv` |
| Back-to-back Viseca bills (no Gap) | `Last_Bill-2025-10-24-to-2025-11-23.csv` then `Last_Bill-2025-11-24-to-2025-12-23.csv` |
| Viseca period from row dates (renamed file) | `Last_Bill-2025-10-24-to-2025-11-23.csv` uploaded under another name |
| Viseca row dated outside the file name's dates (period widened) | `Last_Bill-2025-12-24-to-2026-01-23.csv`, `TRX2025122900000100012` (2025-12-22) |
| Cler text cut at 65 characters inside a word | `20251120_0915_mouvements.csv`, 2025-10-01 (`se`/`rvice`) and 2025-10-12 -1350.00 (`Zür`/`ich`, `A`/`lex`) |
| Cler doubled quotes, and a `;` inside quoted text | `20251120_0915_mouvements.csv`, 2025-10-12 +400.00 |
| Cler identical same-day rows, no reference (occurrence index 0 and 1) | `20251120_0915_mouvements.csv`, two -12.50 on 2025-10-12 |
| Cler negative running balance | `20251120_0915_mouvements.csv`, -50.00 after the 2025-10-12 -1350.00 |

Transfer notes:
- Each side names the other Account's IBAN, except Crédit Agricole. UBS gives it in `Description3`. CAMT gives it in `RltdPties/CdtrAcct` (debits) or `DbtrAcct` (credits).
- The CHF → EUR rate implied is 1.0725 EUR per CHF (0.93240 CHF per EUR). A stubbed rate within ±2% of that accepts the pair, for example 0.9324 CHF/EUR. A rate 3% off rejects it, for example 0.9604 CHF/EUR.

## UBS CSV (`ubs/`)

The format:
- The file is UTF-8 **with a BOM**, with CRLF line endings, `;` separators, and a trailing `;` on every line.
- It starts with a metadata block (`Numéro de compte`, `IBAN` with spaces, `Du`, `Au`, `Solde initial`, `Solde final`, `Évaluation en date du`, `Monnaie`, `Nombre de transactions dans la période sélectionnée`). Then comes one empty line, then the table header.
- Columns: `Date de transaction;Heure de transaction;Date de comptabilisation;Date de valeur;Monnaie;Débit;Crédit;Sous-montant;Solde;No de transaction;Description1;Description2;Description3;Notes de bas de page`.
- Dates are `YYYY-MM-DD`. Decimals use `.` with no thousands separator.
- **`Débit` is already negative** (`-87.45`) and `Crédit` is positive. Exactly one of the two is filled.
- Rows are **newest first**. `Solde` is the balance after the row. Rows with the same booking date keep the bank's order, so walk the file bottom-up.
- `Description1` is the counterparty name and address. `Description2` is the transaction type.
- `Description3` is quoted when it contains `;`, for example `"Raison du paiement: Loyer octobre 2025; IBAN: CH78 0900 0000 0123 4567 8; Frais: 0.00"`. The counterparty IBAN is the value after `IBAN:` with spaces removed. Card rows have no IBAN.
- `Sous-montant` is always empty here. Collective orders with sub-amount rows are not modelled.
- UBS also exports a second wording of the same layout, which the parser accepts too. Its metadata says `Évaluation en` instead of `Monnaie`, and `Nombre de transactions dans cette période` instead of `Nombre de transactions dans la période sélectionnée`. Its currency column is `Devise` instead of `Monnaie`. `Description3` uses `Motif du paiement` for the reason and `Account no. IBAN` for the counterparty IBAN, and may have `Account no.` with a plain account number, which is not read as an IBAN. The fixtures here use the first wording; `src/server/services/imports/parsers/ubs-csv.test.ts` covers the second.

### `ubs-chf-2025-10.csv`

| Period | Solde initial | Solde final | Rows |
|---|---|---|---|
| 2025-10-01 – 2025-10-31 | 8450.35 | 12903.05 | 14 |

Rows are listed oldest first here; the file holds them in the opposite order. A `…` reference is short for `9930…TI0000…`, and the table gives the full value.

| Booking | Value | Amount | No de transaction | Solde | Counterparty / note |
|---|---|---|---|---|---|
| 2025-10-01 | 2025-10-01 | -2150.00 | 9930274TI0000101 | 6300.35 | Régie Exemple SA, IBAN `CH7809000000012345678`, reason "Loyer octobre 2025" |
| 2025-10-02 | 2025-10-01 | -87.45 | 9930275TI0000102 | 6212.90 | Migros card. Trade date 2025-10-01. |
| 2025-10-03 | 2025-10-03 | -45.20 | 9930276TI0000103 | 6167.70 | Coop card |
| 2025-10-06 | 2025-10-04 | -89.90 | 9930279TI0000104 | 6077.80 | Boutique Exemple Sport, purchase (refunded by `…108`) |
| 2025-10-10 | 2025-10-10 | +2000.00 | 9930283TI0000105 | 8077.80 | **Transfer** from BCGE CHF, IBAN `CH3400788000050012345` |
| 2025-10-14 | 2025-10-14 | -1000.00 | 9930287TI0000106 | 7077.80 | **Transfer** to BCGE EUR, IBAN `CH3100788000050012399` |
| 2025-10-15 | 2025-10-15 | -64.90 | 9930288TI0000107 | 7012.90 | Télécom Exemple SA, IBAN `CH2009000000087654321` (the row removed in `-missing-row`) |
| 2025-10-17 | 2025-10-17 | +89.90 | 9930290TI0000108 | 7102.80 | **Refund** from Boutique Exemple Sport |
| 2025-10-20 | 2025-10-18 | -23.15 | 9930293TI0000109 | 7079.65 | Migros card |
| 2025-10-24 | 2025-10-24 | -4.50 | 9930297TI0000110 | 7075.15 | Café Exemple, first of two identical amounts |
| 2025-10-24 | 2025-10-24 | -4.50 | 9930297TI0000111 | 7070.65 | Café Exemple, second |
| 2025-10-24 | 2025-10-25 | +6250.00 | 9930298TI0000112 | 13320.65 | Salary, Employeur Exemple SA, IBAN `CH0300700110000123456` |
| 2025-10-28 | 2025-10-28 | -412.60 | 9930301TI0000113 | 12908.05 | Assurance Maladie Exemple, IBAN `CH0509000000011223344` |
| 2025-10-31 | 2025-10-31 | -5.00 | 9930304TI0000114 | 12903.05 | Account fee, no IBAN |

### `ubs-chf-2025-10-16_2025-11-15-overlap.csv`

| Period | Solde initial | Solde final | Rows |
|---|---|---|---|
| 2025-10-16 – 2025-11-15 | 7012.90 | 10490.30 | 12 |

The file holds `…108` to `…114` from the October export (7 rows, byte-identical), plus 5 new rows. Importing it after the October file adds **5** Transactions and skips **7** duplicates. Its `Solde initial` equals the October running balance after `…107`.

| Booking | Value | Amount | No de transaction | Solde | Counterparty |
|---|---|---|---|---|---|
| 2025-11-03 | 2025-11-01 | -2150.00 | 9930307TI0000115 | 10753.05 | Régie Exemple SA, "Loyer novembre 2025" |
| 2025-11-04 | 2025-11-03 | -102.30 | 9930308TI0000116 | 10650.75 | Migros card |
| 2025-11-07 | 2025-11-07 | -38.70 | 9930311TI0000117 | 10612.05 | Pharmacie Exemple |
| 2025-11-12 | 2025-11-12 | -64.90 | 9930316TI0000118 | 10547.15 | Télécom Exemple SA |
| 2025-11-14 | 2025-11-14 | -56.85 | 9930318TI0000119 | 10490.30 | Coop card |

### `ubs-chf-2025-10-missing-row.csv` (broken on purpose)

This is the October export with row `9930288TI0000107` (2025-10-15, -64.90) deleted. Everything else is unchanged: the metadata (including the row count of 14), and the other rows and their `Solde`.
- `Solde initial` plus the rows gives 12967.95, which is **64.90 more** than `Solde final` (12903.05).
- The running-balance check breaks at **`9930290TI0000108`** (2025-10-17). The previous row's `Solde` 7077.80 plus 89.90 gives 7167.70, but that row's `Solde` is 7102.80. So the gap sits between `…106` (2025-10-14) and `…108` (2025-10-17).

## BCGE CAMT.053 (`bcge/`)

The format:
- `camt.053.001.04` in UTF-8. One `Stmt` per file, with `Acct/Id/IBAN` and `Acct/Ccy`.
- `Bal` holds `OPBD` (dated on the first day) and `CLBD` (dated on the last day). Each `Bal` has an unsigned `Amt` plus a `CdtDbtInd`.
- Each `Ntry` has an unsigned `Amt Ccy`, a `CdtDbtInd`, `Sts`, `BookgDt/Dt`, `ValDt/Dt`, an optional `AcctSvcrRef`, `BkTxCd`, `NtryDtls`, and `AddtlNtryInf`.
- A bundled entry has `NtryDtls/Btch` and several `TxDtls`, each with its own `Amt` and `CdtDbtInd`. A single-detail entry has no `Amt` in `TxDtls`.
- Counterparties are in `TxDtls/RltdPties`. For a debit, the counterparty is `Cdtr`/`CdtrAcct`, and `Dbtr`/`DbtrAcct` is the owner. For a credit it is the other way round. The remittance text is in `RmtInf/Ustrd`.
- Cash, card and fee entries have no `RltdPties`, and their `EndToEndId` is `NOTPROVIDED`.

### `bcge-chf-2025-10.xml`

| Period | OPBD | CLBD | Booked entries | Entries in file |
|---|---|---|---|---|
| 2025-10-01 – 2025-10-31 | 15230.40 | 16908.15 | 8 | 9 (1 `PDNG`) |

| Booking | Value | Amount | AcctSvcrRef | Note |
|---|---|---|---|---|
| 2025-10-02 | 2025-10-02 | -1187.35 | BCGE20251002000117 | **Bundled**, 3 `TxDtls`. Services Industriels Exemple -142.85 (`CH2000788000099887766`, "Facture électricité 09/2025"). Assurance Ménage Exemple SA -389.50 (`CH5300700110000777888`). Garderie Les Exemples -655.00 (`CH1509000000055667788`). |
| 2025-10-05 | 2025-10-05 | -100.00 | — | **No ref**. "Retrait Bancomat BCGE Genève Exemple", occurrence 0. |
| 2025-10-05 | 2025-10-05 | -100.00 | — | **No ref**, identical to the previous entry, occurrence 1 |
| 2025-10-08 | 2025-10-07 | -72.40 | — | **No ref**. "Achat Debit Mastercard Boulangerie Exemple Genève". |
| 2025-10-10 | 2025-10-10 | -2000.00 | BCGE20251010000342 | **Transfer** to UBS, `CdtrAcct` `CH6900235235123456010` |
| 2025-10-15 | 2025-10-15 | +350.00 | BCGE20251015000511 | Caisse d'Allocations Exemple, `CH5600788000044332211` |
| 2025-10-24 | 2025-10-25 | +4800.00 | BCGE20251024000777 | Salary, Employeur Deux Exemple SA, `CH4700700110000654321` |
| 2025-10-31 | 2025-10-31 | -12.50 | BCGE20251031000901 | Account fee |
| — | 2025-11-02 | (-45.00) | BCGE20251031000950 | **`Sts = PDNG`**, no `BookgDt`. Must be skipped, and it is not in the balances. |

### `bcge-chf-2025-11.xml` (next statement)

| Period | OPBD | CLBD | Booked entries |
|---|---|---|---|
| 2025-11-01 – 2025-11-30 | 16908.15 | 21156.65 | 7 |

| Booking | Value | Amount | AcctSvcrRef | Note |
|---|---|---|---|---|
| 2025-11-03 | 2025-11-03 | -45.00 | BCGE20251103000021 | The October `PDNG` card payment, now booked under a new reference |
| 2025-11-03 | 2025-11-03 | -655.00 | BCGE20251103000044 | Garderie Les Exemples |
| 2025-11-07 | 2025-11-07 | -100.00 | — | **No ref**, Bancomat |
| 2025-11-14 | 2025-11-14 | +350.00 | BCGE20251114000512 | Allocations |
| 2025-11-20 | 2025-11-20 | -89.00 | BCGE20251120000630 | Transports Publics Exemple (`CH2909000000099001122`, no street) |
| 2025-11-25 | 2025-11-25 | +4800.00 | BCGE20251125000778 | Salary |
| 2025-11-28 | 2025-11-30 | -12.50 | BCGE20251128000902 | Account fee |

### `bcge-eur-2025-10.xml`

| Period | OPBD | CLBD | Booked entries |
|---|---|---|---|
| 2025-10-01 – 2025-10-31 | 1250.00 | 1819.50 | 3 |

| Booking | Value | Amount | AcctSvcrRef | Note |
|---|---|---|---|---|
| 2025-10-15 | 2025-10-15 | +1072.50 | BCGE20251015000613 | **Cross-currency Transfer** from UBS, `DbtrAcct` `CH6900235235123456010` |
| 2025-10-20 | 2025-10-20 | -500.00 | BCGE20251020000255 | **EUR Transfer** to Crédit Agricole, `CdtrAcct` `FR7618206004006123456789050` |
| 2025-10-31 | 2025-10-31 | -3.00 | — | **No ref**. "Frais de tenue de compte EUR". |

### `bcge-chf-2025-10-tampered.xml` (broken on purpose)

This is `bcge-chf-2025-10.xml` with one entry amount changed. `BCGE20251015000511` reads **+530.00** instead of +350.00. OPBD, CLBD and `TxsSummry` are unchanged, so OPBD plus the booked entries is **180.00 more** than CLBD.

## Crédit Agricole OFX (`credit-agricole/`)

The format:
- OFX 1.02 SGML. A colon-style header (`OFXHEADER:100` … `CHARSET:1252`) comes first, then a blank line.
- The encoding is **Windows-1252** with CRLF line endings. Accents are single bytes (`É` = `0xC9`), and `€` is byte `0x80`. Node's `TextDecoder('windows-1252')` decodes `0x80` as U+0080, not `€`, so use a proper cp1252 table (or iconv).
- **Leaf tags are unclosed** (`<TRNAMT>-38.90`). Aggregates are closed (`</STMTTRN>`).
- `CURDEF` is `EUR`.
- `DTPOSTED` is `YYYYMMDD`, and there is no value date. `TRNTYPE` is always `OTHER`.
- `TRNAMT` always has an explicit sign (`-38.90`, `+500.00`).
- `NAME` is cut at **32 characters**, mid-word. `MEMO` carries the full text.
- There is **only a `LEDGERBAL`** (closing balance at `DTASOF`). There is no opening balance and no `AVAILBAL`.

### `ca-eur-2025-10.ofx`

| Period | LEDGERBAL (closing) | Sum of transactions | Derived opening | Transactions |
|---|---|---|---|---|
| 20251001 – 20251031 | 1342.17 | +361.50 | **980.67** | 7 |

| DTPOSTED | TRNAMT | FITID | NAME (as in file, 32 chars) | Note |
|---|---|---|---|---|
| 20251003 | -38.90 | 2510030000001 | `PRLV SEPA ÉLECTRICITÉ EXEMPLE DI` | Accented text. MEMO "… DISTRIBUTION ÉCHÉANCE 10/2025 RUM EX000123". |
| 20251006 | -24.60 | 2510060000002 | `CARTE X1234 03/10 BOULANGERIE DU` | MEMO contains `CHÂTEAU` |
| 20251010 | -129.99 | 2510100000003 | `CARTE X1234 08/10 MAGASINS EXEMP` | Purchase |
| 20251014 | +129.99 | 2510140000004 | `AVOIR CARTE X1234 13/10 MAGASINS` | **Refund** of the purchase above |
| 20251022 | +500.00 | 2510220000005 | `VIR SEPA RECU /DE ALEX MUSTER /M` | **EUR Transfer** from BCGE EUR (no IBAN in OFX) |
| 20251027 | -15.00 | 2510270000006 | `COTISATION OFFRE COMPTE À COMPOS` | MEMO ends with `15,00 €` (byte `0x80`) |
| 20251030 | -60.00 | 2510300000007 | `RETRAIT DAB 29/10 ANNEMASSE GARE` | Exactly 32 chars, not cut |

Opening-balance cases:
- **New Account:** the preview proposes **980.67** as the opening balance (dated before 2025-10-03, the first transaction).
- **Account with Manual history:** if the Manual transactions (2021–2025) bring the balance at the end of 2025-09-30 to **980.67**, there is no warning. Any other value, for example 1000.00, should warn about the mismatch (here 19.33).

### `ca-eur-2025-10-15_2025-11-14-overlap.ofx`

| Period | LEDGERBAL | Derived opening | Transactions |
|---|---|---|---|
| 20251015 – 20251114 | 1233.32 | 917.17 | 6 |

The file holds `2510220000005`, `…06` and `…07` from the October file (identical), plus 3 new ones. Importing it after the October file adds **3** Transactions. Its derived opening, 917.17, equals the October balance at the end of 2025-10-14, so the existing-history check passes.

| DTPOSTED | TRNAMT | FITID | NAME |
|---|---|---|---|
| 20251104 | -47.15 | 2511040000008 | `CARTE X1234 02/11 SUPERMARCHÉ EX` |
| 20251105 | -38.90 | 2511050000009 | `PRLV SEPA ÉLECTRICITÉ EXEMPLE DI` (same NAME and amount as `…01`, a month later) |
| 20251112 | -22.80 | 2511120000010 | `CARTE X1234 10/11 PHARMACIE DE L` |

### `ca-eur-2025-10-closed-tags.ofx`

This has the same content as `ca-eur-2025-10.ofx`, but every leaf tag is closed (`<TRNAMT>-38.90</TRNAMT>`). A tolerant parser must produce the same result from both.

## Viseca CSV (`viseca/`)

The format:
- UTF-8 **with a BOM**, LF line endings, a trailing empty line, `,` separators. The real export has no quotes, but double quotes are honoured.
- One header row: `TransactionId,CardId,Date,ValutaDate,Amount,Currency,OriginalAmount,OriginalCurrency,MerchantName,MerchantPlace,MerchantCountry,StateType,Details,Type,Exchange Rate`. Columns are found by name.
- `Date` and `ValutaDate` are timestamps (`2025-10-26 10:22:05`, `2025-10-27 00:00:00`). The Transaction date is the date part of `Date`, the value date that of `ValutaDate`. A refund's `ValutaDate` is backdated to the start of the bill.
- **Purchases are positive** and refunds and bill payments negative, with 3 decimals (`52.400`). The parser flips the sign: a purchase is money out of the card Account.
- `OriginalAmount` / `OriginalCurrency` give a foreign purchase's amount, added to the raw description (`MUSEUM SHOP EXEMPLE · Boston, USA · 12.50 USD`). In the card's own currency they may still differ from `Amount` (a fee): `Amount` is booked.
- `StateType`: only `BOOKED` rows are imported.
- `TransactionId` is the bank reference. `CardId` (two cards here, a main and a partner card), `Type` and `Exchange Rate` are dropped.
- Rows are not in date order; the bill payment comes last.
- No IBAN, no balances, no statement period in the file. The file name carries the bill's period: Viseca names it `Last_Bill-2026-10-24-to-2026-11-23.csv`, and an upload may add a prefix. The Import's period is the two dates of a name ending in `YYYY-MM-DD-to-YYYY-MM-DD.csv`, widened to the earliest and latest booked row date when a row falls outside them. A name that doesn't end that way (a renamed file), or whose dates are impossible or reversed, gives the earliest and latest booked row dates instead.

Setting the card up: the Account's opening balance is **minus the debt before the first imported bill** (here -1250.00, the previous bill, paid by `TRX2025102900000100002`). Each bill's total goes in as a **negative Balance snapshot on its closing date** (here -896.55 on 2025-11-23).

### `Last_Bill-2025-10-24-to-2025-11-23.csv`

Starts with a BOM. Period from the name: 2025-10-24 – 2025-11-23 (rows alone span 2025-10-26 – 2025-11-20).

| Booked rows | Rows in file | Sum (signs flipped) | Balance after, from -1250.00 |
|---|---|---|---|
| 7 | 8 (1 `PENDING`) | +353.45 | **-896.55** |

Rows oldest first (the file's order differs). Amounts are as imported, signs flipped.

| Date | ValutaDate | Amount | TransactionId | Note |
|---|---|---|---|---|
| 2025-10-26 | 2025-10-27 | -52.40 | TRX2025102700000100001 | Migros Exemple, Zürich, CHE |
| 2025-10-29 | 2025-10-24 | +1250.00 | TRX2025102900000100002 | **Bill payment** "Votre paiement - Merci", no `CardId`, no `MerchantName` |
| 2025-11-01 | 2025-11-03 | -10.85 | TRX2025110300000100003 | **Foreign**, 12.500 USD, Boston, USA |
| 2025-11-03 | 2025-11-04 | -899.00 | TRX2025110400000100004 | Brico Exemple, no place |
| 2025-11-07 | 2025-10-24 | +149.90 | TRX2025111000000100005 | **Backdated refund**, Electro Exemple |
| 2025-11-14 | 2025-11-15 | -64.30 | TRX2025111500000100006 | **Amount ≠ OriginalAmount** (62.950 CHF), partner card, Nicosia, CYP |
| 2025-11-20 | 2025-11-21 | -19.90 | TRX2025112100000100008 | Streaming Exemple, empty `Details` |
| 2025-11-22 | 2025-11-23 | (-23.50) | TRX2025112300000100007 | **`PENDING`**: skipped |

### `Bill-2025-11-10-to-2025-12-09.csv` (overlapping)

No BOM. Period from the name: 2025-11-10 – 2025-12-09, every row inside it.

| Booked rows | New after the first bill | Sum of new rows | Balance after |
|---|---|---|---|
| 6 | 4 (2 duplicates: `…06`, `…08`) | +752.10 | **-144.45** |

| Date | ValutaDate | Amount | TransactionId | Note |
|---|---|---|---|---|
| 2025-11-14 | 2025-11-15 | -64.30 | TRX2025111500000100006 | Duplicate |
| 2025-11-20 | 2025-11-21 | -19.90 | TRX2025112100000100008 | Duplicate |
| 2025-11-22 | 2025-11-23 | -23.50 | TRX2025112300000100007 | Now `BOOKED`: new |
| 2025-11-27 | 2025-11-28 | -74.25 | TRX2025112800000100009 | Coop Exemple, Zürich, CHE |
| 2025-11-28 | 2025-11-24 | +896.55 | TRX2025112900000100010 | **Bill payment** of the first bill |
| 2025-12-04 | 2025-12-05 | -46.70 | TRX2025120500000100011 | **Foreign**, 49.900 EUR, Annecy, FRA, partner card |

### `Last_Bill-2025-11-24-to-2025-12-23.csv` (next, back to back)

No BOM. Starts the day after the first bill ends. Its rows are three of the overlapping bill's (`…09`, `…10`, `…11`), all inside 2025-11-24 – 2025-12-23, so the rows alone would leave a Gap from 2025-11-21 to 2025-11-26 after the first bill.

| Booked rows | Sum (signs flipped) | Balance after the first bill |
|---|---|---|
| 3 | +775.60 | **-120.95** |

| Date | ValutaDate | Amount | TransactionId | Note |
|---|---|---|---|---|
| 2025-11-27 | 2025-11-28 | -74.25 | TRX2025112800000100009 | Coop Exemple, Zürich, CHE |
| 2025-11-28 | 2025-11-24 | +896.55 | TRX2025112900000100010 | **Bill payment** of the first bill |
| 2025-12-04 | 2025-12-05 | -46.70 | TRX2025120500000100011 | **Foreign**, 49.900 EUR, Annecy, FRA, partner card |

### `Last_Bill-2025-12-24-to-2026-01-23.csv` (late-booked row)

No BOM. Follows the next bill back to back, but one row is dated 2025-12-22, before the name's 2025-12-24: it was booked too late for the previous bill. The Import's period widens to 2025-12-22 – 2026-01-23.

| Booked rows | Sum (signs flipped) | Balance after the next bill |
|---|---|---|
| 3 | +29.75 | **-91.20** |

| Date | ValutaDate | Amount | TransactionId | Note |
|---|---|---|---|---|
| 2025-12-22 | 2025-12-29 | -32.80 | TRX2025122900000100012 | **Dated before the bill's start**, Pharmacie Exemple, Genève, CHE |
| 2025-12-28 | 2025-12-24 | +120.95 | TRX2025122900000100014 | **Bill payment** of the next bill |
| 2026-01-02 | 2026-01-03 | -58.40 | TRX2026010300000100013 | Migros Exemple, Zürich, CHE |

## Cler CSV (`cler/`)

The format:
- Windows-1252, LF line endings, `;` separators. One header row and no metadata block. The **newest row comes first**.
- Columns: `Date de comptabilisation`, `Type d'ordre`, `Libellé`, `Montant débité (CHF)`, `Montant crédité (CHF)`, `Solde (CHF)`. The Currency is only in the amount headers.
- Dates are `DD.MM.YYYY`. Amounts are unsigned with a decimal point, in either the debit or the credit column. `Solde` is the balance after the row, and may be negative.
- `Libellé` is quoted when it spans several lines or holds `"` (doubled) or `;`. Cler cuts text every 65 characters, even inside a word: such a line continues in the next. Other line breaks separate words.
- No IBAN, bank reference, value date or statement period. The file name starts with the export's date and time (`YYYYMMDD_HHMM_`).
- Order types are French or German, as the order was given.

### `20251120_0915_mouvements.csv`

The full history, from a balance of 0.00. Period 2025-10-01 – 2025-11-20.

| Opening | Closing | Rows |
|---|---|---|
| 0.00 | 320.00 | 7 |

Oldest first:

| Booking | Order type | Amount | Solde | Note |
|---|---|---|---|---|
| 2025-10-01 | Crédit | +1500.00 | 1500.00 | Employeur Exemple SA, 4 lines, one cut at 65 characters |
| 2025-10-05 | Paiement en Suisse via conseiller | -200.00 | 1300.00 | Régie Exemple SA, 4 lines |
| 2025-10-12 | Dauerauftrag | -1350.00 | -50.00 | German, 3 lines, two cut at 65 characters |
| 2025-10-12 | Crédit | +400.00 | 350.00 | Association "Les Amis" Exemple |
| 2025-10-12 | Achat TWINT | -12.50 | 337.50 | Café Exemple, first of two identical rows |
| 2025-10-12 | Achat TWINT | -12.50 | 325.00 | Café Exemple, second |
| 2025-11-03 | Prix des prestations | -5.00 | 320.00 | Account fee |

### `20251210_1430_mouvements-overlap.csv` (overlapping)

Period 2025-10-12 – 2025-12-10. It holds the 5 rows of the full history from 2025-10-12 on, byte-identical, plus 2 new ones.

| Opening | Closing | Rows |
|---|---|---|
| 1300.00 | 300.00 | 7 |

| Booking | Order type | Amount | Solde | Note |
|---|---|---|---|---|
| 2025-11-25 | Vergütung | +75.25 | 395.25 | Muster Immobilien AG |
| 2025-12-01 | Achat TWINT | -95.25 | 300.00 | Boulangerie Exemple |

## `.gitattributes`

These are byte-level fixtures: a BOM, CRLF line endings and Windows-1252. `.gitattributes` in this folder marks `.ofx` as binary and `.csv`/`.xml` as `-text`, so git never rewrites them.

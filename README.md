# Finance Manager

**A self-hosted, single-user web app for tracking household finances across banks and currencies.** Import the statements you already download, check them against what your banks report, and see where your money went. Finance Manager records and analyses; it does not budget, connect to your banks, or move money.

## From bank statements to a household view

1. **Create your Accounts.** Each Account is a ledger at a Bank, in one fixed Currency. Track current and savings accounts, credit cards, loans, and other balances in the same place.
2. **Import a statement.** Preview the Transactions, review duplicates and proposed Transfers, and check Statement balances where the export provides them. Use Manual transactions or Balance snapshots where exports are incomplete or unavailable.
3. **Classify what moved.** Assign Categories, Payees, and Tags. Use ordered Rules for repeatable classification, or Split a Transaction across several Categories. Manual edits take precedence over Rules.
4. **Check the result.** The Account Ledger shows the running balance and flags differences against Statement balances. The Completeness check surfaces missing or stale Imports and Gaps, so a tidy report does not hide an incomplete record.
5. **Read Analytics.** Start with Net worth, Net cash flow, and Profit and loss. Compare Periods, follow spending by Category or Payee, and open the Transactions behind a figure where a Drill-down applies.

### Supported Import formats

| Format | Example |
| --- | --- |
| CAMT.053 | BCGE account statement |
| OFX | Crédit Agricole account export |
| UBS CSV | UBS account export |
| Viseca CSV | Viseca booked credit-card movements |
| Cler CSV | Cler account export |

Each Account uses one Import format. CSV support is specific to the layouts above, not a generic spreadsheet mapper. Use a Balance snapshot when you need a bank balance that the export does not supply.

### How to read the numbers

- **Transfers are not income or expense.** Link the two sides of money moving between your Accounts, even across currencies. A credit-card bill payment can be a Transfer when you track both Accounts.
- **Profit and Net cash flow answer different questions.** Profit is income minus expense. Net cash flow also includes Capital and Unclassified amounts, but leaves out Transfers. Capital covers one-off movements such as a property sale or a pension buy-in.
- **The Ledger uses the Account’s Currency; Analytics reports in CHF.** Net worth can change without new Transactions when FX rates move. Profit and loss separates the FX effect and Other balance changes from Net cash flow.
- **Recurring payments come from recorded Transactions.** The app can flag a Price increase or a Missed payment. If the relevant period is not covered by your Imports, it distinguishes that from a confirmed miss. It does not schedule payments.

See the [Glossary](GLOSSARY.md) for exact definitions.

### Optional second opinion

**Copy critique prompt** in Analytics lets you preview and copy the figures for the selected Period and any Card Periods, with Financial health over the selected Period, then paste them into an assistant of your choice. The prompt contains figures only, with no individual Transactions, Payees, or Banks. Finance Manager does not send the prompt or call an AI service.

## Run locally

Use Node.js 24, pnpm 10.28.0, and PostgreSQL 16 (the version used in CI). Start PostgreSQL and create an empty database matching your `DATABASE_URL`.

```sh
pnpm install --frozen-lockfile
cp .env.example .env.local
openssl rand -base64 32
```

Set `DATABASE_URL` in `.env.local` and paste the generated value as `TOTP_ENCRYPTION_KEY`. Keep both values out of Git.

```sh
pnpm db:migrate
pnpm dev
```

Open <http://localhost:3000>. On first run, choose a password, enrol an authenticator app, and save the recovery codes. To load historical FX rates, run `pnpm fx:backfill`.

## Deploy and operate

The root [Dockerfile](Dockerfile) builds the app. At startup, the container checks its required configuration, applies pending SQL migrations, and serves on `$PORT` (default 3000). Use `/api/health` as the web health check. The build itself does not need database credentials or a TOTP key.

The reference deployment uses Railway in an EU region:

| Service | Configuration |
| --- | --- |
| Web | Root `Dockerfile`, one replica, `DATABASE_URL` and `TOTP_ENCRYPTION_KEY` set, `/api/health` as its health check (allow 120 seconds for startup). Leave the default start command in place so migrations run. |
| FX rates | Same image and database; run `pnpm fx:fetch` on a daily schedule. See the [FX rates runbook](docs/runbooks/fx-rates.md). |
| Backup | Separate image built from `deploy/backup/Dockerfile`; pulls are encrypted with `age`. See the [backup and restore runbook](docs/runbooks/backup-and-restore.md) for key custody, scheduling, and restore checks. |

Protect access to a fresh instance until you have completed first-run setup. The app uses a password plus TOTP, with one-time recovery codes. Keep `TOTP_ENCRYPTION_KEY` in a password manager, separate from database backups. If you lose the credentials or the key, `pnpm auth:reset` in the app environment resets sign-in and revokes existing sessions. There is no email reset.

## Development

Next.js App Router, React, TypeScript, Tailwind CSS, and PostgreSQL. Domain logic lives in `src/server/services/`; routes and server actions in `src/app/` call those services. SQL migrations live in `migrations/`; use `pnpm db:new-migration <name>` to scaffold one and `pnpm db:migrate` to apply pending migrations.

| Command | Purpose |
| --- | --- |
| `pnpm check` | Lint, formatting check, TypeScript check, and Vitest tests |
| `pnpm test:coverage` | Test coverage, including the service and database code |
| `pnpm exec playwright install chromium` | Install Chromium for local end-to-end tests |
| `pnpm test:e2e` | Playwright against a production build |
| `E2E_SHARD=1/4 pnpm test:e2e` | One of four balanced parts of the end-to-end tests, as CI runs them |
| `pnpm test:e2e:dev` | Playwright against the development server |

The test harnesses create temporary PostgreSQL databases. Set `TEST_DATABASE_ADMIN_URL` if your local server differs from `.env.example`; use a local or dedicated test server with a role that can create databases, not production. The backup tests also need `age` and PostgreSQL client tools.

- [Product specification](docs/specs/v1-finance-manager.md), [Glossary](GLOSSARY.md), and [Architecture decisions](docs/adr/)
- [Design system](docs/design-system.md)
- [Bank-file anonymiser](tools/anonymiser/README.md): review anonymised output before committing a fixture. The tool preserves amounts and dates, so use synthetic fixtures when those values are sensitive.

## Licence

[MIT](LICENSE).

import type { HistoryEntityType } from '@/server/services/history';
import type { ActorType } from '@/server/services/context';

/** What History calls each kind of item, in the glossary's words. */
export const ENTITY_LABELS: Readonly<Record<HistoryEntityType, string>> = {
  bank: 'Bank',
  account: 'Account',
  settings: 'Settings',
  import: 'Import',
  transaction: 'Transaction',
  balance_snapshot: 'Balance snapshot',
  category_group: 'Category group',
  category: 'Category',
  payee: 'Payee',
  tag: 'Tag',
  rule: 'Rule',
  transfer: 'Transfer',
  recurring_payment_dismissal: 'Dismissal',
  mortgage: 'Mortgage',
  tranche: 'Tranche',
  pledge: 'Pledged 3a',
  real_estate: 'Real Estate',
  valuation: 'Valuation',
  holder: 'Holder',
  pension_asset: 'Pension asset',
  pension_asset_value: 'Pension asset value',
  life_policy: 'Life policy',
  life_policy_value: 'Surrender value',
  tax_group: 'Tax group',
  tax_fx_rate: 'Tax FX rate',
};

export const ACTOR_LABELS: Readonly<Record<ActorType, string>> = {
  manual: 'Manual edit',
  rule: 'Rule',
  import: 'Import',
  system: 'System',
};

/** The recorded fields whose name in words is not simply their own, spelled out. */
const FIELD_LABELS: Readonly<Record<string, string>> = {
  accountId: 'Account',
  actions: 'Sets',
  addedCount: 'Transactions added',
  archivedAt: 'Archived',
  average: 'Average rate',
  bankId: 'Bank',
  bundledDetails: 'Bundled details',
  charges: 'Charges',
  conditions: 'Conditions',
  counterpartyIban: 'Counterparty IBAN',
  counterpartyName: 'Counterparty',
  currency: 'Currency',
  duplicateCount: 'Duplicates left out',
  enabled: 'On',
  groupId: 'Category group',
  holderId: 'Holder',
  iban: 'IBAN',
  importId: 'Import',
  isDormant: 'Dormant',
  isManual: 'Manual transaction',
  isTiedTo3a: 'Tied to 3a',
  lifePolicyId: 'Life policy',
  linkedCount: 'Transactions linked',
  lockedFields: 'Locked fields',
  maturityDate: 'Maturity date',
  mortgageId: 'Mortgage',
  pensionAssetId: 'Pension asset',
  rateBasisPoints: 'Rate',
  rawDescription: 'Bank description',
  realEstateId: 'Real Estate',
  reconciliationStatus: 'Reconciliation',
  replacesTrancheId: 'Replaces Tranche',
  sort: 'Position',
  statementFrom: 'Statement from',
  statementTo: 'Statement to',
  taxGroupId: 'Tax group',
  taxYear: 'Tax year',
  transferId: 'Transfer',
  undoneAt: 'Undone',
  yearEnd: 'Year-end rate',
};

/** What a recorded field is called: "amountMinor" is "Amount", "openingDate" "Opening date". */
export function fieldLabel(field: string): string {
  const label = FIELD_LABELS[field];
  if (label) return label;
  const words = field
    .replace(/Minor$/, '')
    .replace(/([A-Z])/g, ' $1')
    .toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
}
